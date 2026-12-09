import { Injectable } from "@nestjs/common";
import nodemailer from "nodemailer";

@Injectable()
export class EmailService {
  isConfigured() {
    return Boolean(
      process.env.SMTP_HOST &&
        process.env.SMTP_FROM &&
        (process.env.SMTP_USER ? process.env.SMTP_PASS : true),
    );
  }

  async send(to: string, subject: string, body: string) {
    if (!to) return { sent: false, error: "Destinatario vacío" };
    if (!this.isConfigured()) return { sent: false, error: "SMTP no configurado" };

    const port = Number(process.env.SMTP_PORT ?? 587);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth:
        process.env.SMTP_USER || process.env.SMTP_PASS
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM,
      to,
      subject,
      text: body,
    });
    return { sent: true };
  }
}
