const { Document, Version } = require('../models');

// Store active users per document
const documentUsers = new Map();

const setupSocketHandlers = (io) => {
  io.on('connection', (socket) => {
    console.log(`🔌 [SOCKET] User connected: ${socket.user.username} (${socket.id})`);

    // Join a document room
    socket.on('join-document', async (documentId) => {
      console.log(`📄 [SOCKET] ${socket.user.username} joining document: ${documentId}`);
      try {
        const document = await Document.findById(documentId)
          .populate('owner', 'username email avatar')
          .populate('collaborators.user', 'username email avatar');

        if (!document) {
          socket.emit('error', { message: 'Document not found' });
          return;
        }

        // Check access permission
        const isOwner = document.owner._id.toString() === socket.user._id.toString();
        const isCollaborator = document.collaborators.some(
          c => c.user._id.toString() === socket.user._id.toString()
        );

        if (!isOwner && !isCollaborator && !document.isPublic) {
          socket.emit('error', { message: 'Access denied' });
          return;
        }

        // Leave any previous document room
        const rooms = Array.from(socket.rooms);
        rooms.forEach(room => {
          if (room !== socket.id && room.startsWith('doc:')) {
            socket.leave(room);
            removeUserFromDocument(room.replace('doc:', ''), socket.user._id);
          }
        });

        // Join the new document room
        const room = `doc:${documentId}`;
        socket.join(room);

        // Add user to document users
        addUserToDocument(documentId, {
          id: socket.user._id.toString(),
          username: socket.user.username,
          avatar: socket.user.avatar,
          socketId: socket.id
        });

        // Send current document content
        socket.emit('document-loaded', {
          document: {
            id: document._id,
            title: document.title,
            content: document.content,
            owner: document.owner,
            collaborators: document.collaborators,
            isPublic: document.isPublic,
            updatedAt: document.updatedAt
          }
        });

        // Notify others about new user
        socket.to(room).emit('user-joined', {
          user: {
            id: socket.user._id,
            username: socket.user.username,
            avatar: socket.user.avatar
          }
        });

        // Send active users list
        io.to(room).emit('active-users', {
          users: getDocumentUsers(documentId)
        });

        console.log(`✅ [SOCKET] ${socket.user.username} joined document: ${documentId}`);
      } catch (error) {
        console.error('❌ [SOCKET] Join document error:', error);
        socket.emit('error', { message: 'Failed to join document' });
      }
    });

    // Handle document content change
    socket.on('document-change', async ({ documentId, content, title }) => {
      console.log(`📝 [SOCKET] ${socket.user.username} updating document: ${documentId}`);
      try {
        const room = `doc:${documentId}`;

        // Check if user is in the room
        if (!socket.rooms.has(room)) {
          socket.emit('error', { message: 'Not in document room' });
          return;
        }

        // Update document in database
        const document = await Document.findById(documentId);
        
        if (!document) {
          socket.emit('error', { message: 'Document not found' });
          return;
        }

        // Check write permission
        const isOwner = document.owner.toString() === socket.user._id.toString();
        const collaborator = document.collaborators.find(
          c => c.user.toString() === socket.user._id.toString()
        );
        const hasWriteAccess = isOwner || (collaborator && collaborator.permission === 'write');

        if (!hasWriteAccess) {
          socket.emit('error', { message: 'No write permission' });
          return;
        }

        // Update document
        if (content !== undefined) document.content = content;
        if (title !== undefined) document.title = title;
        document.lastEditedBy = socket.user._id;
        
        await document.save();

        // Broadcast changes to other users in the room
        socket.to(room).emit('document-updated', {
          content: document.content,
          title: document.title,
          lastEditedBy: {
            id: socket.user._id,
            username: socket.user.username
          },
          updatedAt: document.updatedAt
        });

        console.log(`✅ [SOCKET] Document updated by ${socket.user.username}`);
      } catch (error) {
        console.error('❌ [SOCKET] Document change error:', error);
        socket.emit('error', { message: 'Failed to update document' });
      }
    });

    // Handle cursor position change
    socket.on('cursor-change', ({ documentId, position }) => {
      const room = `doc:${documentId}`;
      
      if (!socket.rooms.has(room)) return;

      socket.to(room).emit('cursor-updated', {
        userId: socket.user._id,
        username: socket.user.username,
        position
      });
      
      // Note: Cursor changes are frequent, uncomment for debugging
      // console.log(`🖱️ [SOCKET] Cursor moved by ${socket.user.username}`);
    });

    // Handle selection change
    socket.on('selection-change', ({ documentId, selection }) => {
      const room = `doc:${documentId}`;
      
      if (!socket.rooms.has(room)) return;

      socket.to(room).emit('selection-updated', {
        userId: socket.user._id,
        username: socket.user.username,
        selection
      });
      
      // Note: Selection changes are frequent, uncomment for debugging
      // console.log(`📋 [SOCKET] Selection changed by ${socket.user.username}`);
    });

    // Handle save version
    socket.on('save-version', async ({ documentId, description }) => {
      try {
        const document = await Document.findById(documentId);
        
        if (!document) {
          socket.emit('error', { message: 'Document not found' });
          return;
        }

        // Check write permission
        const isOwner = document.owner.toString() === socket.user._id.toString();
        const collaborator = document.collaborators.find(
          c => c.user.toString() === socket.user._id.toString()
        );
        const hasWriteAccess = isOwner || (collaborator && collaborator.permission === 'write');

        if (!hasWriteAccess) {
          socket.emit('error', { message: 'No write permission' });
          return;
        }

        // Get latest version number
        const latestVersion = await Version.findOne({ document: documentId })
          .sort({ versionNumber: -1 });

        const newVersionNumber = latestVersion ? latestVersion.versionNumber + 1 : 1;

        // Create new version
        const version = await Version.create({
          document: documentId,
          content: document.content,
          title: document.title,
          versionNumber: newVersionNumber,
          createdBy: socket.user._id,
          description: description || `Version ${newVersionNumber}`
        });

        await version.populate('createdBy', 'username email avatar');

        // Notify all users in the room
        const room = `doc:${documentId}`;
        io.to(room).emit('version-saved', { version });

        console.log(`💾 [SOCKET] Version ${newVersionNumber} saved for document ${documentId} by ${socket.user.username}`);
      } catch (error) {
        console.error('❌ [SOCKET] Save version error:', error);
        socket.emit('error', { message: 'Failed to save version' });
      }
    });

    // Handle leaving document
    socket.on('leave-document', (documentId) => {
      const room = `doc:${documentId}`;
      socket.leave(room);
      
      removeUserFromDocument(documentId, socket.user._id);
      
      socket.to(room).emit('user-left', {
        userId: socket.user._id,
        username: socket.user.username
      });

      io.to(room).emit('active-users', {
        users: getDocumentUsers(documentId)
      });

      console.log(`👋 [SOCKET] ${socket.user.username} left document: ${documentId}`);
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log(`🔴 [SOCKET] User disconnected: ${socket.user.username} (${socket.id})`);
      
      // Remove user from all documents
      documentUsers.forEach((users, documentId) => {
        const userIndex = users.findIndex(u => u.socketId === socket.id);
        if (userIndex !== -1) {
          users.splice(userIndex, 1);
          
          const room = `doc:${documentId}`;
          io.to(room).emit('user-left', {
            userId: socket.user._id,
            username: socket.user.username
          });
          
          io.to(room).emit('active-users', {
            users: getDocumentUsers(documentId)
          });
        }
      });
    });
  });
};

// Helper functions for managing document users
function addUserToDocument(documentId, user) {
  if (!documentUsers.has(documentId)) {
    documentUsers.set(documentId, []);
  }
  
  const users = documentUsers.get(documentId);
  const existingIndex = users.findIndex(u => u.id === user.id);
  
  if (existingIndex !== -1) {
    users[existingIndex] = user;
  } else {
    users.push(user);
  }
}

function removeUserFromDocument(documentId, userId) {
  if (!documentUsers.has(documentId)) return;
  
  const users = documentUsers.get(documentId);
  const index = users.findIndex(u => u.id === userId.toString());
  
  if (index !== -1) {
    users.splice(index, 1);
  }
  
  if (users.length === 0) {
    documentUsers.delete(documentId);
  }
}

function getDocumentUsers(documentId) {
  return documentUsers.get(documentId) || [];
}

module.exports = { setupSocketHandlers };
