// Email notification for contact-form messages, via the Resend API.
//
// The message is always saved to the database first (dashboard inbox);
// this email is a heads-up copy so a recruiter's message is seen the
// same day. Sending is best-effort: the caller logs a failure and the
// visitor still gets a success response.
//
// Without RESEND_API_KEY the notification is skipped silently, so the
// site works exactly as before until the key is configured. The key
// stays on the server and is never sent to the browser.
//
// Resend's free tier sends from onboarding@resend.dev and, until a
// custom domain is verified, only delivers to the email address the
// Resend account was created with — sign up with the inbox that
// should receive these notifications.

const RESEND_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'Portfolio <onboarding@resend.dev>';
const DEFAULT_SITE_URL = 'https://adnane-mld-portfolio.vercel.app';
const TIMEOUT_MS = 8000;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Sends one notification email. Resolves { sent: true }, or
// { sent: false, skipped: true } when no API key / recipient is
// configured. Throws on a network error or a non-2xx Resend reply;
// the caller decides how to log it.
async function sendContactNotification(
  { name, email, message },
  { apiKey = '', to = '', from = '', siteUrl = '', fetchImpl } = {}
) {
  if (!apiKey || !to) return { sent: false, skipped: true };

  const doFetch = fetchImpl || fetch;
  const dashboardUrl = `${(siteUrl || DEFAULT_SITE_URL).replace(/\/+$/, '')}/admin`;
  const subject = `New portfolio message from ${name}`;

  const text = [
    `New message from your portfolio contact form.`,
    ``,
    `Name: ${name}`,
    `Email: ${email}`,
    ``,
    message,
    ``,
    `Reply to this email to answer ${name} directly, or read it in`,
    `your dashboard: ${dashboardUrl}`,
  ].join('\n');

  const html = [
    `<p>New message from your portfolio contact form.</p>`,
    `<p><strong>Name:</strong> ${escapeHtml(name)}<br>`,
    `<strong>Email:</strong> ${escapeHtml(email)}</p>`,
    `<p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>`,
    `<p>Reply to this email to answer ${escapeHtml(name)} directly, or ` +
      `<a href="${escapeHtml(dashboardUrl)}">read it in your dashboard</a>.</p>`,
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await doFetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: from || DEFAULT_FROM,
        to: [to],
        reply_to: email,
        subject,
        text,
        html,
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw new Error(`Resend replied ${res.status}`);
  }
  return { sent: true };
}

module.exports = { sendContactNotification, escapeHtml, DEFAULT_FROM, DEFAULT_SITE_URL };
