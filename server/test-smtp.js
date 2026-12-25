
import dotenv from "dotenv";
import nodemailer from "nodemailer";

const result = dotenv.config();

console.log("ENV FILE ERROR:", result.error?.message || "None");
console.log("SMTP HOST:", process.env.SMTP_HOST);
console.log("SMTP USER:", process.env.SMTP_USER);
console.log("SMTP PASS LOADED:", !!process.env.SMTP_PASS);

async function testSMTP() {
  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS?.replace(/\s/g, "")
      }
    });

    await transporter.verify();
    console.log("SMTP Connection Successful!");

    await transporter.sendMail({
      from: process.env.SMTP_FROM,
      to: process.env.SMTP_USER,
      subject: "UNIQUE COLLECTION SMTP Test",
      text: "Your SMTP is working successfully!"
    });

    console.log("Test Email Sent Successfully!");
  } catch (error) {
    console.log("SMTP Error:", error.message);
  }
}

testSMTP();
