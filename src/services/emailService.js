const nodemailer = require('nodemailer');

// Create transporter
const createTransporter = () => {
  // Use SMTP if configured (works in any environment)
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    console.log('📧 [EMAIL] Using SMTP transport:', process.env.SMTP_HOST);
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }
  
  // For Gmail (if configured)
  if (process.env.GMAIL_USER && process.env.GMAIL_PASS) {
    console.log('📧 [EMAIL] Using Gmail transport');
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_PASS // Use App Password, not regular password
      }
    });
  }
  
  // Default: Log to console (development mode without email config)
  console.log('⚠️ [EMAIL] No email transport configured - emails will be logged to console');
  return null;
};

const transporter = createTransporter();

// Send verification email
const sendVerificationEmail = async (user, verificationToken) => {
  const verificationUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/verify-email/${verificationToken}`;
  
  // Use SMTP_USER as from address if EMAIL_FROM not set
  const fromEmail = process.env.EMAIL_FROM || process.env.SMTP_USER || 'noreply@collabdocs.com';
  
  const mailOptions = {
    from: `"CollabDocs" <${fromEmail}>`,
    to: user.email,
    subject: 'Verify your email - CollabDocs',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
          .button { display: inline-block; background: #6366f1; color: white; padding: 14px 30px; text-decoration: none; border-radius: 8px; font-weight: 600; margin: 20px 0; }
          .button:hover { background: #4f46e5; }
          .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 14px; }
          .link { color: #6366f1; word-break: break-all; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin: 0; font-size: 28px;">📝 CollabDocs</h1>
            <p style="margin: 10px 0 0 0; opacity: 0.9;">Real-time Collaboration Platform</p>
          </div>
          <div class="content">
            <h2 style="color: #1f2937; margin-top: 0;">Welcome, ${user.username}! 👋</h2>
            <p>Thank you for signing up for CollabDocs. To complete your registration and start collaborating, please verify your email address.</p>
            
            <div style="text-align: center;">
              <a href="${verificationUrl}" class="button">Verify Email Address</a>
            </div>
            
            <p style="color: #6b7280; font-size: 14px;">Or copy and paste this link into your browser:</p>
            <p class="link" style="font-size: 14px;">${verificationUrl}</p>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 25px 0;">
            
            <p style="color: #6b7280; font-size: 14px;">
              ⏰ This link will expire in 24 hours.<br>
              If you didn't create an account, you can safely ignore this email.
            </p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} CollabDocs. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `
  };

  if (transporter) {
    try {
      const info = await transporter.sendMail(mailOptions);
      console.log(`📧 [EMAIL] Verification email sent to ${user.email}`);
      console.log(`📧 [EMAIL] Message ID: ${info.messageId}`);
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error('❌ [EMAIL] Error sending email:', error.message);
      throw error;
    }
  } else {
    // Development mode: Log the verification link
    console.log('═══════════════════════════════════════════════════════════');
    console.log('📧 [EMAIL] Development Mode - Email would be sent:');
    console.log(`   To: ${user.email}`);
    console.log(`   Subject: Verify your email - CollabDocs`);
    console.log(`   Verification URL: ${verificationUrl}`);
    console.log('═══════════════════════════════════════════════════════════');
    return { success: true, devMode: true, verificationUrl };
  }
};

// Send password reset email (for future use)
const sendPasswordResetEmail = async (user, resetToken) => {
  const resetUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/reset-password/${resetToken}`;
  
  const mailOptions = {
    from: process.env.EMAIL_FROM || '"CollabDocs" <noreply@collabdocs.com>',
    to: user.email,
    subject: 'Reset your password - CollabDocs',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Password Reset Request</h2>
        <p>Hi ${user.username},</p>
        <p>You requested to reset your password. Click the button below to set a new password:</p>
        <a href="${resetUrl}" style="display: inline-block; background: #6366f1; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 16px 0;">Reset Password</a>
        <p>If you didn't request this, please ignore this email.</p>
        <p>This link will expire in 1 hour.</p>
      </div>
    `
  };

  if (transporter) {
    const info = await transporter.sendMail(mailOptions);
    console.log(`📧 [EMAIL] Password reset email sent to ${user.email}`);
    return { success: true, messageId: info.messageId };
  } else {
    console.log(`📧 [EMAIL] Dev Mode - Password reset URL: ${resetUrl}`);
    return { success: true, devMode: true, resetUrl };
  }
};

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail
};
