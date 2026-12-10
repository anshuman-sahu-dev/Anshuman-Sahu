const nodemailer = require('nodemailer');
const config = require('./env');
const logger = require('../utils/logger');

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: config.smtp.secure,
  auth: {
    user: config.smtp.user,
    pass: config.smtp.pass,
  },
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
  tls: {
    rejectUnauthorized: config.nodeEnv === 'production',
  },
});

// Verify SMTP connection configuration at startup for long-lived server processes
if (
  config.nodeEnv !== 'test' &&
  !process.env.VERCEL &&
  config.smtp.user &&
  config.smtp.pass &&
  config.smtp.pass !== 'your_gmail_app_password_here'
) {
  transporter.verify((error) => {
    if (error) {
      logger.warn(`⚠️ SMTP Verification failed: ${error.message}. Emails will fail until valid credentials are provided.`);
    } else {
      logger.info('✅ SMTP Mailer is verified and ready to dispatch emails');
    }
  });
} else if (config.nodeEnv !== 'test' && !process.env.VERCEL) {
  logger.info('ℹ️ SMTP credentials not configured in environment. Emails will fail until valid credentials are provided.');
}

module.exports = transporter;
