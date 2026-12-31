import { escapeHtml, oneLine } from "@/lib/emails/html";

export function reviewEmail({
  clientName,
  fileTitle,
  projectName,
  decision,
  comment,
  link,
}: {
  clientName: string;
  fileTitle: string;
  projectName: string;
  decision: "approved" | "changes_requested";
  comment: string | null;
  link: string;
}) {
  const approved = decision === "approved";
  const action = approved ? "approved" : "requested changes on";
  const subject = oneLine(`${clientName} ${action} "${fileTitle}"`);

  // Everything a person typed goes through escapeHtml before entering the HTML
  const client = escapeHtml(clientName);
  const file = escapeHtml(fileTitle);
  const project = escapeHtml(projectName);
  const safeLink = escapeHtml(link);
  const commentHtml = comment ? escapeHtml(comment).replace(/\n/g, "<br>") : "";

  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#16162a">
  <h1 style="font-size:20px;margin:0 0 16px">
    ${approved ? "A file was approved" : "Changes were requested"}
  </h1>
  <p style="font-size:15px;line-height:1.5">
    <strong>${client}</strong> ${approved ? "approved" : "requested changes on"}
    <strong>${file}</strong> in <strong>${project}</strong>.
  </p>
  ${
    commentHtml
      ? `<p style="font-size:15px;line-height:1.5;background:#f4f3ef;border-radius:8px;padding:12px 16px">${commentHtml}</p>`
      : ""
  }
  <p style="margin:24px 0">
    <a href="${safeLink}"
       style="background:#4f46e5;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">
      Open the project
    </a>
  </p>
</div>`;

  const text = [
    `${clientName} ${action} "${fileTitle}" in ${projectName}.`,
    comment ? `\nTheir comment:\n${comment}` : "",
    `\nOpen the project: ${link}`,
  ].join("\n");

  return { subject, html, text };
}