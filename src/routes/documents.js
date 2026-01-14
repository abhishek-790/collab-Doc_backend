const express = require('express');
const router = express.Router();
const { Document, Version } = require('../models');
const { protect } = require('../middleware/auth');

// @route   GET /api/documents
// @desc    Get all documents for current user (owned or collaborated)
// @access  Private
router.get('/', protect, async (req, res) => {
  try {
    const documents = await Document.find({
      $or: [
        { owner: req.user._id },
        { 'collaborators.user': req.user._id }
      ]
    })
    .populate('owner', 'username email avatar')
    .populate('collaborators.user', 'username email avatar')
    .populate('lastEditedBy', 'username')
    .sort({ updatedAt: -1 });
    
    res.json({
      success: true,
      data: { documents }
    });
  } catch (error) {
    console.error('❌ [DOC] Get documents error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   POST /api/documents
// @desc    Create a new document
// @access  Private
router.post('/', protect, async (req, res) => {
  try {
    const { title, content } = req.body;
    
    const document = new Document({
      title: title || 'Untitled Document',
      content: content || '',
      owner: req.user._id,
      lastEditedBy: req.user._id
    });
    
    await document.save();
    
    // Create initial version
    await Version.create({
      document: document._id,
      content: document.content,
      title: document.title,
      versionNumber: 1,
      createdBy: req.user._id,
      description: 'Initial version'
    });
    
    await document.populate('owner', 'username email avatar');
    
    console.log(`📄 [DOC] Document created: "${document.title}" by ${req.user.username}`);
    
    res.status(201).json({
      success: true,
      data: { document }
    });
  } catch (error) {
    console.error('❌ [DOC] Create document error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   GET /api/documents/:id
// @desc    Get a single document
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const document = await Document.findById(req.params.id)
      .populate('owner', 'username email avatar')
      .populate('collaborators.user', 'username email avatar')
      .populate('lastEditedBy', 'username');
    
    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }
    
    // Check access permission
    const isOwner = document.owner._id.toString() === req.user._id.toString();
    const isCollaborator = document.collaborators.some(
      c => c.user._id.toString() === req.user._id.toString()
    );
    
    if (!isOwner && !isCollaborator && !document.isPublic) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }
    
    res.json({
      success: true,
      data: { document }
    });
  } catch (error) {
    console.error('❌ [DOC] Get document error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   PUT /api/documents/:id
// @desc    Update a document
// @access  Private
router.put('/:id', protect, async (req, res) => {
  try {
    const { title, content, isPublic } = req.body;
    
    const document = await Document.findById(req.params.id);
    
    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }
    
    // Check write permission
    const isOwner = document.owner.toString() === req.user._id.toString();
    const collaborator = document.collaborators.find(
      c => c.user.toString() === req.user._id.toString()
    );
    const hasWriteAccess = isOwner || (collaborator && collaborator.permission === 'write');
    
    if (!hasWriteAccess) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to edit this document'
      });
    }
    
    // Update document
    if (title !== undefined) document.title = title;
    if (content !== undefined) document.content = content;
    if (isPublic !== undefined && isOwner) document.isPublic = isPublic;
    document.lastEditedBy = req.user._id;
    
    await document.save();
    
    await document.populate('owner', 'username email avatar');
    await document.populate('collaborators.user', 'username email avatar');
    await document.populate('lastEditedBy', 'username');
    
    console.log(`✏️ [DOC] Document updated: "${document.title}" by ${req.user.username}`);
    
    res.json({
      success: true,
      data: { document }
    });
  } catch (error) {
    console.error('❌ [DOC] Update document error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   DELETE /api/documents/:id
// @desc    Delete a document
// @access  Private (Owner only)
router.delete('/:id', protect, async (req, res) => {
  try {
    const document = await Document.findById(req.params.id);
    
    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }
    
    // Only owner can delete
    if (document.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Only the owner can delete this document'
      });
    }
    
    // Delete all versions
    await Version.deleteMany({ document: document._id });
    
    // Delete document
    await document.deleteOne();
    
    console.log(`🗑️ [DOC] Document deleted: ${req.params.id} by ${req.user.username}`);
    
    res.json({
      success: true,
      message: 'Document deleted successfully'
    });
  } catch (error) {
    console.error('❌ [DOC] Delete document error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   POST /api/documents/:id/collaborators
// @desc    Add a collaborator to a document
// @access  Private (Owner only)
router.post('/:id/collaborators', protect, async (req, res) => {
  try {
    const { userId, permission } = req.body;
    
    const document = await Document.findById(req.params.id);
    
    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }
    
    // Only owner can add collaborators
    if (document.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Only the owner can add collaborators'
      });
    }
    
    // Check if already a collaborator
    const existingCollaborator = document.collaborators.find(
      c => c.user.toString() === userId
    );
    
    if (existingCollaborator) {
      return res.status(400).json({
        success: false,
        message: 'User is already a collaborator'
      });
    }
    
    // Can't add owner as collaborator
    if (userId === document.owner.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Cannot add owner as collaborator'
      });
    }
    
    document.collaborators.push({
      user: userId,
      permission: permission || 'write'
    });
    
    await document.save();
    
    await document.populate('owner', 'username email avatar');
    await document.populate('collaborators.user', 'username email avatar');
    
    console.log(`👥 [DOC] Collaborator added to "${document.title}" by ${req.user.username}`);
    
    res.status(201).json({
      success: true,
      data: { document }
    });
  } catch (error) {
    console.error('❌ [DOC] Add collaborator error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   DELETE /api/documents/:id/collaborators/:userId
// @desc    Remove a collaborator from a document
// @access  Private (Owner only)
router.delete('/:id/collaborators/:userId', protect, async (req, res) => {
  try {
    const document = await Document.findById(req.params.id);
    
    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }
    
    // Only owner can remove collaborators
    if (document.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Only the owner can remove collaborators'
      });
    }
    
    document.collaborators = document.collaborators.filter(
      c => c.user.toString() !== req.params.userId
    );
    
    await document.save();
    
    await document.populate('owner', 'username email avatar');
    await document.populate('collaborators.user', 'username email avatar');
    
    console.log(`👤 [DOC] Collaborator removed from "${document.title}" by ${req.user.username}`);
    
    res.json({
      success: true,
      data: { document }
    });
  } catch (error) {
    console.error('❌ [DOC] Remove collaborator error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

module.exports = router;
