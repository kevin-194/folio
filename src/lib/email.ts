import { Resend } from "resend";
type EmailInput  ={
    to:string;
    subject:string;
    html: string;
  text: string;
};
export async function sendEmail({to,subject,html,text}:EmailInput): Promise<boolean>{
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;

    if(!apiKey|| !from){
        console.error("Email is not configured: RESEND_API_KEY or EMAIL_FROM is missing.")
        return false;
    }
    const testRecipient =process.env.EMAIL_TEST_RECIPIENT;
    const actualTo= testRecipient || to;
    const actualSubject= testRecipient ? `[for ${to}] ${subject}` : subject;

    try{
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from,
      to: actualTo,
      subject: actualSubject,
      html,
      text,
    });

    if (error) {
      console.error("Email failed:", error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Email failed:", error);
    return false;
  }
}
