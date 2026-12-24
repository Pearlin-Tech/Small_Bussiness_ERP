import dns from 'node:dns/promises';
import net from 'node:net';
import nodemailer from 'nodemailer';

const blocked = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3]]) blocked.addSubnet(ip, bits, 'ipv4');

/**
 * The mail server name is typed by a user, so it must not reach the server's own network.
 * The address is resolved once, checked, and used directly; TLS still validates the original host name.
 */
export async function smtpTransport({ host, port, user, password }) {
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(host || '')) throw new Error('Enter a mail server name such as smtp.gmail.com.');
  const found = await dns.lookup(host, { family: 4 }).catch(() => null);
  if (!found) throw new Error(`The mail server ${host} was not found.`);
  if (blocked.check(found.address, 'ipv4')) throw new Error('That mail server address is not allowed.');
  const p = Number(port) || 465;
  return nodemailer.createTransport({
    host: found.address, port: p, secure: p === 465, requireTLS: p !== 465, auth: { user, pass: password }, tls: { servername: host },
    connectionTimeout: 12_000, greetingTimeout: 12_000, socketTimeout: 20_000,
  });
}

export function smtpReason(err) {
  if (err.code === 'EAUTH') return 'The mailbox or password was not accepted. Gmail and Zoho need an app password, not your normal password.';
  if (['ETIMEDOUT', 'ECONNECTION', 'ESOCKET', 'ECONNREFUSED'].includes(err.code)) return 'The mail server did not respond. Check the server name and port.';
  return err.message;
}
