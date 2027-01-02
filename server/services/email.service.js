/**
 * ProjectHive Enterprise Email Service
 * High-delivery multi-provider architecture:
 * 1. Gmail SMTP (100% Inbox delivery via App Password)
 * 2. Resend API (Clean modern transactional email)
 * 3. Brevo HTTP API (Global transactional relay)
 * 4. Fallback Console Logger (Local dev without credentials)
 */
import nodemailer from 'nodemailer';
import { queueService } from './queue.service.js';

// Register background queue processor for transactional emails
queueService.registerHandler('send_email', async (jobData) => {
  return await sendEmail(jobData);
});

export function queueEmail(emailData) {
  return queueService.enqueue('send_email', emailData, { maxAttempts: 3, timeoutMs: 12000 });
}

const FRONTEND_URL = process.env.NODE_ENV === 'production'
  ? (process.env.FRONTEND_URL_PROD || process.env.FRONTEND_URL || 'https://projecthive-bd.vercel.app')
  : (process.env.FRONTEND_URL || 'http://localhost:3000');

const FROM_EMAIL = process.env.GMAIL_USER || process.env.EMAIL_FROM || process.env.BREVO_FROM_EMAIL || 'timonbiswas33@gmail.com';
const FROM_NAME  = 'ProjectHive';

// ─── 1. Gmail SMTP Transporter ───────────────────────────────────────────────
let gmailTransporter = null;
if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
  gmailTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
  console.log('[Email] ✅ Gmail SMTP configured — primary inbox delivery active.');
}

// ─── 2. Brevo SMTP Relay Transporter ─────────────────────────────────────────
let brevoSmtpTransporter = null;
const brevoSmtpKey = process.env.BREVO_SMTP_KEY || process.env.BREVO_API_KEY;
const brevoSmtpUser = process.env.BREVO_SMTP_LOGIN;
if (brevoSmtpKey && brevoSmtpUser) {
  brevoSmtpTransporter = nodemailer.createTransport({
    host: process.env.BREVO_SMTP_HOST || 'smtp-relay.brevo.com',
    port: parseInt(process.env.BREVO_SMTP_PORT || '587', 10),
    secure: false,
    auth: {
      user: brevoSmtpUser,
      pass: brevoSmtpKey,
    },
  });
  console.log('[Email] ✅ Brevo SMTP Relay configured — transactional delivery active.');
}

export function emailConfigured() {
  return Boolean(gmailTransporter || brevoSmtpTransporter || process.env.RESEND_API_KEY || process.env.BREVO_API_KEY);
}

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Generic notification email used by the notification engine. */
export function sendNotificationEmail({ to, firstName, title, message, url }) {
  return sendEmail({
    to,
    toName: firstName,
    subject: title,
    html: emailWrapper({
      badge: 'NOTIFICATION',
      title: escapeHtml(title),
      content: `<p style="margin:0 0 24px;font-size:15px;color:#374151;line-height:1.7;">${escapeHtml(message)}</p>
        <p style="text-align:center;margin:0 0 20px;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 30px;background:#111827;color:#FFFFFF;font-weight:600;text-decoration:none;border-radius:6px;">Open ProjectHive</a></p>
        <p style="margin:0;font-size:12px;color:#6B7280;text-align:center;">You can turn these emails off in Settings, under Notifications.</p>`,
    }),
  });
}

export async function sendUniversityVerificationEmail(to, firstName, university, token) {
  const url = `${FRONTEND_URL}/university/confirm?token=${token}`;
  queueEmail({
    to,
    toName: firstName,
    subject: 'Confirm your university affiliation',
    html: emailWrapper({
      badge: 'UNIVERSITY VERIFICATION',
      title: 'Confirm your university',
      content: `<p style="margin:0 0 24px;font-size:15px;color:#374151;line-height:1.7;">Hello ${escapeHtml(firstName)}, confirm that you study or work at ${escapeHtml(university)}. The link works for 24 hours.</p>
        <p style="text-align:center;margin:0 0 20px;"><a href="${url}" style="display:inline-block;padding:14px 30px;background:#111827;color:#FFFFFF;font-weight:600;text-decoration:none;border-radius:6px;">Confirm affiliation</a></p>
        <p style="margin:0;font-size:12px;color:#6B7280;text-align:center;">If you did not ask for this, ignore this email.</p>`,
    }),
  });
}

// ─── Unified Send Helper ─────────────────────────────────────────────────────
function htmlToText(html) {
  return String(html || '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|tr|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function sendEmail({ to, toName = '', subject, html, text }) {
  const plainText = text || htmlToText(html);
  // Strategy 1: Gmail SMTP (preferred if configured)
  if (gmailTransporter) {
    try {
      const info = await gmailTransporter.sendMail({
        from: `"${FROM_NAME}" <${process.env.GMAIL_USER}>`,
        to,
        subject,
        text: plainText,
        html,
      });
      console.log('[Email] ✉️  Gmail sent to:', to, '| messageId:', info.messageId);
      return { ok: true, messageId: info.messageId, provider: 'gmail' };
    } catch (err) {
      console.error('[Email] Gmail SMTP error:', err.message, '— falling back...');
    }
  }

  // Strategy 2: Brevo SMTP Relay (Active via Render Environment)
  if (brevoSmtpTransporter) {
    try {
      const fromAddr = process.env.BREVO_FROM_EMAIL || 'timonbiswas33@gmail.com';
      const info = await brevoSmtpTransporter.sendMail({
        from: `"${FROM_NAME}" <${fromAddr}>`,
        to,
        subject,
        text: plainText,
        html,
      });
      console.log('[Email] ✉️  Brevo SMTP sent to:', to, '| messageId:', info.messageId);
      return { ok: true, messageId: info.messageId, provider: 'brevo-smtp' };
    } catch (err) {
      console.error('[Email] Brevo SMTP error:', err.message, '— falling back...');
    }
  }

  // Strategy 2: Resend API
  if (process.env.RESEND_API_KEY) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${FROM_NAME} <${process.env.EMAIL_FROM || 'onboarding@resend.dev'}>`,
          to: [to],
          subject,
          text: plainText,
          html,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        console.log('[Email] ✉️  Resend sent to:', to, '| id:', data.id);
        return { ok: true, messageId: data.id, provider: 'resend' };
      }
    } catch (err) {
      console.error('[Email] Resend API error:', err.message);
    }
  }

  // Strategy 3: Brevo HTTP API
  if (process.env.BREVO_API_KEY) {
    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'content-type': 'application/json',
          'api-key': process.env.BREVO_API_KEY,
        },
        body: JSON.stringify({
          sender: { name: FROM_NAME, email: FROM_EMAIL },
          to: [{ email: to, name: toName || to }],
          replyTo: { email: FROM_EMAIL, name: FROM_NAME },
          subject,
          textContent: plainText,
          htmlContent: html,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        const data = await res.json();
        console.log('[Email] ✉️  Brevo sent to:', to, '| messageId:', data.messageId);
        return { ok: true, messageId: data.messageId, provider: 'brevo' };
      }
    } catch (err) {
      console.error('[Email] Brevo API error:', err.message);
    }
  }

  // Reached when nothing is configured or every provider failed. Never report this as delivered.
  const error = emailConfigured() ? 'All email providers failed' : 'No email provider is configured';
  console.error(`[Email] NOT SENT "${subject}": ${error}`);
  return { ok: false, error, provider: null };
}

// ─── Master Modern Email Wrapper ─────────────────────────────────────────────
function emailWrapper({ badge = 'PROJECTHIVE', title, subtitle, content }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title || 'ProjectHive'}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAFAFA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;-webkit-font-smoothing:antialiased;">
  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color:#FAFAFA;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;overflow:hidden;">

          <!-- Header -->
          <tr>
            <td style="padding:28px 36px 20px;border-bottom:1px solid #F3F4F6;">
              <table width="100%" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="left" style="vertical-align:middle;">
                    <table border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="vertical-align:middle;padding-right:10px;">
                          <img src="https://projecthive-bd.vercel.app/logo.png"
                               alt="ProjectHive"
                               width="28"
                               height="28"
                               style="display:block;width:28px;height:28px;border-radius:7px;border:0;" />
                        </td>
                        <td style="vertical-align:middle;font-size:16px;font-weight:700;letter-spacing:-0.3px;color:#111827;">
                          ProjectHive
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:4px 10px;background-color:#F3F4F6;border:1px solid #E5E7EB;border-radius:999px;font-size:10px;font-weight:600;letter-spacing:0.6px;color:#4B5563;text-transform:uppercase;">
                      ${badge}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Title -->
          <tr>
            <td style="padding:32px 36px 8px;">
              <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;letter-spacing:-0.4px;line-height:1.3;">
                ${title}
              </h1>
              ${subtitle ? `<p style="margin:0;font-size:14px;color:#6B7280;line-height:1.55;">${subtitle}</p>` : ''}
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:16px 36px 32px;font-size:14px;color:#374151;line-height:1.65;">
              ${content}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#FAFAFA;padding:20px 36px;border-top:1px solid #E5E7EB;">
              <p style="margin:0 0 6px;font-size:12px;color:#6B7280;line-height:1.5;">
                &copy; ${new Date().getFullYear()} ProjectHive &middot; University Collaboration Platform
              </p>
              <p style="margin:0;font-size:11px;color:#9CA3AF;line-height:1.5;">
                <a href="https://projecthive-bd.vercel.app" style="color:#6B7280;text-decoration:underline;">Website</a>
                &nbsp;&middot;&nbsp;
                <a href="https://projecthive-bd.vercel.app/help" style="color:#6B7280;text-decoration:underline;">Help</a>
                &nbsp;&middot;&nbsp;
                <a href="https://projecthive-bd.vercel.app/privacy" style="color:#6B7280;text-decoration:underline;">Privacy</a>
                &nbsp;&middot;&nbsp;
                <a href="https://projecthive-bd.vercel.app/terms" style="color:#6B7280;text-decoration:underline;">Terms</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// ─── 1. Verification Email ───────────────────────────────────────────────────
export async function sendVerificationEmail(email, firstName, token) {
  const verifyUrl = `${FRONTEND_URL}/verify-email?token=${token}`;

  const content = `
    <p style="margin:0 0 16px;font-size:15px;color:#374151;line-height:1.7;">
      Hello <strong style="color:#111827;">${escapeHtml(firstName || 'Developer')}</strong>,
    </p>
    <p style="margin:0 0 14px;font-size:15px;color:#6B7280;line-height:1.7;">
      Welcome to <strong style="color:#6366F1;">ProjectHive</strong>!
    </p>
    <p style="margin:0 0 24px;font-size:15px;color:#6B7280;line-height:1.7;">
      Thank you for joining our collaboration community. Please verify your email address to confirm your account and continue your registration.
    </p>

    <!-- Call to Action Button -->
    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
      <tr>
        <td align="center">
          <a href="${verifyUrl}"
             target="_blank"
             style="display:inline-block;padding:16px 36px;background:#111827;color:#FFFFFF;font-size:15px;font-weight:800;text-decoration:none;border-radius:14px;box-shadow:0 10px 25px -5px rgba(99,102,241,0.4);letter-spacing:0.2px;">
            Verify My Email →
          </a>
        </td>
      </tr>
    </table>

    <!-- Expiration & Fallback Link Box -->
    <div style="background-color:#0E1526;border:1px solid #E5E7EB;border-radius:14px;padding:16px;margin-bottom:24px;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#6366F1;text-transform:uppercase;letter-spacing:0.5px;">
        ⏱ Verification link expires in 24 hours
      </p>
      <p style="margin:0 0 10px;font-size:12px;color:#6B7280;line-height:1.5;">
        This verification link is unique to your account and expires according to the configured authentication policy. If the button above does not work, copy and paste this link into your browser:
      </p>
      <div style="font-family:monospace;font-size:11px;color:#6B7280;background:#FFFFFF;padding:10px 12px;border-radius:8px;word-break:break-all;border:1px solid #E5E7EB;">
        ${verifyUrl}
      </div>
    </div>

    <p style="margin:0 0 16px;font-size:12px;color:#6B7280;text-align:center;line-height:1.5;">
      If you did not create this account, you can safely ignore this email.
    </p>

    <div style="border-top:1px solid #E5E7EB;padding-top:16px;text-align:center;">
      <p style="margin:0;font-size:12px;color:#6B7280;font-weight:600;">
        Regards,<br /><span style="color:#111827;">ProjectHive Team</span>
      </p>
    </div>
  `;

  // Asynchronously queue to prevent blocking user HTTP registration response
  queueEmail({
    to: email,
    toName: firstName,
    subject: 'Verify Your ProjectHive Account',
    html: emailWrapper({
      badge: 'ACCOUNT VERIFICATION',
      title: 'Verify Your ProjectHive Account',
      subtitle: 'Confirm your credentials to unlock developer collaboration',
      content,
    }),
  });

  return { ok: true, queued: true };
}

// ─── 2. Welcome Email ────────────────────────────────────────────────────────
export async function sendWelcomeEmail(email, firstName) {
  const dashUrl = `${FRONTEND_URL}/dashboard`;

  const content = `
    <p style="margin:0 0 20px;font-size:15px;color:#374151;line-height:1.7;">
      Welcome aboard, <strong style="color:#111827;">${escapeHtml(firstName || 'Developer')}</strong>! 🎉
    </p>
    <p style="margin:0 0 24px;font-size:14px;color:#6B7280;line-height:1.7;">
      Your email is officially verified. Your developer identity is live across the ProjectHive ecosystem. Here is how you can jump in right now:
    </p>

    <!-- Checklist -->
    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
      <tr>
        <td style="padding:12px;background:#F9FAFB;border-radius:12px;margin-bottom:8px;border:1px solid #E5E7EB;">
          <table width="100%" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td width="32" style="font-size:18px;">🚀</td>
              <td style="font-size:13px;color:#1F2937;font-weight:600;">Showcase Your Projects</td>
            </tr>
            <tr>
              <td></td>
              <td style="font-size:12px;color:#6B7280;padding-top:2px;">Connect GitHub repos, preview commits, and generate automated AI code reviews.</td>
            </tr>
          </table>
        </td>
      </tr>
      <tr><td style="height:8px;"></td></tr>
      <tr>
        <td style="padding:12px;background:#F9FAFB;border-radius:12px;border:1px solid #E5E7EB;">
          <table width="100%" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td width="32" style="font-size:18px;">👥</td>
              <td style="font-size:13px;color:#1F2937;font-weight:600;">Recruit or Join Hackathon Teams</td>
            </tr>
            <tr>
              <td></td>
              <td style="font-size:12px;color:#6B7280;padding-top:2px;">Find collaborators with complementary frontend, backend, AI, and design skills.</td>
            </tr>
          </table>
        </td>
      </tr>
      <tr><td style="height:8px;"></td></tr>
      <tr>
        <td style="padding:12px;background:#F9FAFB;border-radius:12px;border:1px solid #E5E7EB;">
          <table width="100%" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td width="32" style="font-size:18px;">✨</td>
              <td style="font-size:13px;color:#1F2937;font-weight:600;">Explore Hive AI Intelligence</td>
            </tr>
            <tr>
              <td></td>
              <td style="font-size:12px;color:#6B7280;padding-top:2px;">Contextual multimodal assistance for code explanations, PR reviews, and ideation.</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:16px;">
      <tr>
        <td align="center">
          <a href="${dashUrl}"
             target="_blank"
             style="display:inline-block;padding:15px 36px;background:#111827;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;border-radius:14px;box-shadow:0 10px 25px -5px rgba(99,102,241,0.4);">
            Go to Your Dashboard →
          </a>
        </td>
      </tr>
    </table>
  `;

  // Asynchronously queue welcome email
  queueEmail({
    to: email,
    toName: firstName,
    subject: '🎉 Welcome to ProjectHive!',
    html: emailWrapper({
      badge: 'GET STARTED',
      title: 'Welcome to the Hive',
      subtitle: 'Your workspace is ready for collaboration',
      content,
    }),
  });

  return { ok: true, queued: true };
}

// ─── 3. Password Reset Email ─────────────────────────────────────────────────
export async function sendPasswordResetEmail(email, firstName, token) {
  const resetUrl = `${FRONTEND_URL}/reset-password?token=${token}`;

  const content = `
    <p style="margin:0 0 16px;font-size:15px;color:#374151;line-height:1.7;">
      Hello <strong style="color:#111827;">${escapeHtml(firstName || 'Developer')}</strong>,
    </p>
    <p style="margin:0 0 24px;font-size:15px;color:#6B7280;line-height:1.7;">
      We received a request to reset your ProjectHive account password. Click the button below to create a new password.
    </p>

    <!-- Call to Action Button -->
    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
      <tr>
        <td align="center">
          <a href="${resetUrl}"
             target="_blank"
             style="display:inline-block;padding:16px 36px;background:#111827;color:#FFFFFF;font-size:15px;font-weight:800;text-decoration:none;border-radius:14px;box-shadow:0 10px 25px -5px rgba(99,102,241,0.4);letter-spacing:0.2px;">
            Reset My Password →
          </a>
        </td>
      </tr>
    </table>

    <!-- Expiration & Fallback Link Box -->
    <div style="background-color:#0E1526;border:1px solid #E5E7EB;border-radius:14px;padding:16px;margin-bottom:24px;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#F43F5E;text-transform:uppercase;letter-spacing:0.5px;">
        ⏱ Link expires in 1 hour
      </p>
      <p style="margin:0 0 10px;font-size:12px;color:#6B7280;line-height:1.5;">
        This password reset link is single-use and will expire shortly. If the button above does not work, copy and paste this link into your browser:
      </p>
      <div style="font-family:monospace;font-size:11px;color:#6B7280;background:#FFFFFF;padding:10px 12px;border-radius:8px;word-break:break-all;border:1px solid #E5E7EB;">
        ${resetUrl}
      </div>
    </div>

    <p style="margin:0 0 16px;font-size:12px;color:#6B7280;text-align:center;line-height:1.5;">
      If you did not request this change, you can ignore this email. Your current password will remain unchanged.
    </p>

    <div style="border-top:1px solid #E5E7EB;padding-top:16px;text-align:center;">
      <p style="margin:0;font-size:12px;color:#6B7280;font-weight:600;">
        Regards,<br /><span style="color:#111827;">ProjectHive Team</span>
      </p>
    </div>
  `;

  // Asynchronously queue to prevent blocking user HTTP password recovery response
  queueEmail({
    to: email,
    toName: firstName,
    subject: 'Reset Your ProjectHive Password',
    html: emailWrapper({
      badge: 'SECURITY ALERT',
      title: 'Reset Your ProjectHive Password',
      subtitle: 'Create a new secure password for your account',
      content,
    }),
  });

  return { ok: true, queued: true };
}
