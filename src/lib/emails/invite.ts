// Turns text into something safe to place inside HTML
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function inviteEmail({
  agencyName,
  link,
}: {
  agencyName: string;
  link: string;
}) {
  // A subject must be one plain line
  const subject = `${agencyName.replace(/[\r\n]+/g, " ")} invited you to Folio`;

  const name = escapeHtml(agencyName);
  const safeLink = escapeHtml(link);

  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#16162a">
  <h1 style="font-size:20px;margin:0 0 16px">You're invited to Folio</h1>
  <p style="font-size:15px;line-height:1.5">
    <strong>${name}</strong> has invited you to see your projects and share
    feedback on Folio.
  </p>
  <p style="margin:24px 0">
    <a href="${safeLink}"
       style="background:#4f46e5;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">
      Accept invitation
    </a>
  </p>
  <p style="font-size:13px;color:#666a7a;line-height:1.5">
    This link works for 7 days, and only for the email address it was sent to.
    If you weren't expecting this, you can ignore this email.
  </p>
</div>`;

  const text = [
    `${agencyName} has invited you to see your projects and share feedback on Folio.`,
    "",
    `Accept the invitation: ${link}`,
    "",
    "This link works for 7 days, and only for the email address it was sent to.",
    "If you weren't expecting this, you can ignore this email.",
  ].join("\n");

  return { subject, html, text };
}