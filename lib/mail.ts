export async function sendReset(email: string, token: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from || !process.env.APP_URL) throw new Error('Email delivery is not configured');
  const link = new URL('/?reset=' + encodeURIComponent(token), process.env.APP_URL).toString();
  const response = await fetch('https://api.resend.com/emails', {
    method:'POST', headers:{ Authorization:`Bearer ${key}`, 'Content-Type':'application/json' },
    body:JSON.stringify({from,to:email,subject:'Reset your ByteBites password',text:`Open this link to reset your password. It expires in 30 minutes.\n\n${link}\n\nIf you did not request this, you can ignore it.`}),
  });
  if (!response.ok) throw new Error('Email delivery failed');
}
