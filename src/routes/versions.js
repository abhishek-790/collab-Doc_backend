const express = require('express');
const router = express.Router();
const { Document, Version } = require('../models');
const { protect } = require('../middleware/auth');

// @route   GET /api/versions/:documentId
// @desc    Get all versions of a document
// @access  Private
router.get('/:documentId', protect, async (req, res) => {
  try {
    const document = await Document.findById(req.params.documentId);
    
    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }
    
    // Check access permission
    const isOwner = document.owner.toString() === req.user._id.toString();
    const isCollaborator = document.collaborators.some(
      c => c.user.toString() === req.user._id.toString()
    );
    
    if (!isOwner && !isCollaborator && !document.isPublic) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }
    
    const versions = await Version.find({ document: req.params.documentId })
      .populate('createdBy', 'username email avatar')
      .sort({ versionNumber: -1 });
    
    res.json({
      success: true,
      data: { versions }
    });
  } catch (error) {
    console.error('❌ [VERSION] Get versions error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   POST /api/versions/:documentId
// @desc    Create a new version (snapshot) of a document
// @access  Private
router.post('/:documentId', protect, async (req, res) => {
  try {
    const { description } = req.body;
    
    const document = await Document.findById(req.params.documentId);
    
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
        message: 'You do not have permission to create versions'
      });
    }
    
    // Get the latest version number
    const latestVersion = await Version.findOne({ document: document._id })
      .sort({ versionNumber: -1 });
    
    const newVersionNumber = latestVersion ? latestVersion.versionNumber + 1 : 1;
    
    const version = await Version.create({
      document: document._id,
      content: document.content,
      title: document.title,
      versionNumber: newVersionNumber,
      createdBy: req.user._id,
      description: description || `Version ${newVersionNumber}`
    });
    
    await version.populate('createdBy', 'username email avatar');
    
    console.log(`💾 [VERSION] Version ${newVersionNumber} created for document ${req.params.documentId} by ${req.user.username}`);
    
    res.status(201).json({
      success: true,
      data: { version }
    });
  } catch (error) {
    console.error('❌ [VERSION] Create version error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   GET /api/versions/:documentId/:versionId
// @desc    Get a specific version
// @access  Private
router.get('/:documentId/:versionId', protect, async (req, res) => {
  try {
    const document = await Document.findById(req.params.documentId);
    
    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }
    
    // Check access permission
    const isOwner = document.owner.toString() === req.user._id.toString();
    const isCollaborator = document.collaborators.some(
      c => c.user.toString() === req.user._id.toString()
    );
    
    if (!isOwner && !isCollaborator && !document.isPublic) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }
    
    const version = await Version.findById(req.params.versionId)
      .populate('createdBy', 'username email avatar');
    
    if (!version || version.document.toString() !== req.params.documentId) {
      return res.status(404).json({
        success: false,
        message: 'Version not found'
      });
    }
    
    res.json({
      success: true,
      data: { version }
    });
  } catch (error) {
    console.error('❌ [VERSION] Get version error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   POST /api/versions/:documentId/:versionId/restore
// @desc    Restore document to a specific version
// @access  Private
router.post('/:documentId/:versionId/restore', protect, async (req, res) => {
  try {
    const document = await Document.findById(req.params.documentId);
    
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
        message: 'You do not have permission to restore versions'
      });
    }
    
    const version = await Version.findById(req.params.versionId);
    
    if (!version || version.document.toString() !== req.params.documentId) {
      return res.status(404).json({
        success: false,
        message: 'Version not found'
      });
    }
    
    // Create a new version before restoring (to preserve current state)
    const latestVersion = await Version.findOne({ document: document._id })
      .sort({ versionNumber: -1 });
    
    const newVersionNumber = latestVersion ? latestVersion.versionNumber + 1 : 1;
    
    await Version.create({
      document: document._id,
      content: document.content,
      title: document.title,
      versionNumber: newVersionNumber,
      createdBy: req.user._id,
      description: `Auto-saved before restoring to version ${version.versionNumber}`
    });
    
    // Restore document to the selected version
    document.content = version.content;
    document.title = version.title;
    document.lastEditedBy = req.user._id;
    
    await document.save();
    
    await document.populate('owner', 'username email avatar');
    await document.populate('collaborators.user', 'username email avatar');
    await document.populate('lastEditedBy', 'username');
    
    console.log(`⏮️ [VERSION] Document ${req.params.documentId} restored to version ${version.versionNumber} by ${req.user.username}`);
    
    res.json({
      success: true,
      data: { document },
      message: `Document restored to version ${version.versionNumber}`
    });
  } catch (error) {
    console.error('❌ [VERSION] Restore version error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

module.exports = router;
