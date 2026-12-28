import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { appUrl } from "./env";

const g = globalThis as unknown as { __kiteMail?: Transporter };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type Mail = { to: string; subject: string; lines: string[]; code?: string; button?: { label: string; path: string } };

/**
 * Sends through any SMTP service (SMTP_URL, MAIL_FROM). Without SMTP_URL, a development server prints the mail to
 * its console; a production server refuses, because nobody could confirm an address.
 */
export async function sendMail(m: Mail): Promise<void> {
  const text = [...m.lines, ...(m.code ? [m.code] : []), ...(m.button ? [`${m.button.label}: ${appUrl()}${m.button.path}`] : [])].join("\n\n");
  const smtp = process.env.SMTP_URL?.trim();
  if (!smtp) {
    if (process.env.NODE_ENV === "production") throw new Error("Email is not set up (SMTP_URL).");
    console.log(`[mail] to ${m.to}: ${m.subject}\n${text}`);
    return;
  }
  g.__kiteMail ??= nodemailer.createTransport(smtp);
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:15px;line-height:1.55;color:#111b2e;max-width:480px;margin:0 auto;padding:24px">
<p style="font-weight:800;font-size:18px;color:#111b2e">Guava Kite <span style="font-size:12px;background:#ffb61e;border-radius:12px;padding:2px 7px">Beta</span></p>${m.lines.map((l) => `<p>${esc(l)}</p>`).join("")}
${m.code ? `<p style="font-size:30px;font-weight:800;letter-spacing:8px;background:#eef3f5;border-radius:12px;padding:16px;text-align:center">${esc(m.code)}</p>` : ""}
${m.button ? `<p><a href="${esc(appUrl() + m.button.path)}" style="display:inline-block;background:#111b2e;color:#fff;text-decoration:none;font-weight:700;padding:11px 18px;border-radius:10px">${esc(m.button.label)}</a></p>` : ""}</div>`;
  await g.__kiteMail.sendMail({ from: process.env.MAIL_FROM?.trim() || "Guava Kite <no-reply@localhost>", to: m.to, subject: m.subject, text, html });
}
