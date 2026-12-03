const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const bcrypt = require('bcryptjs');
const { getPool, pool } = require('../backend/db');

async function secret(prompt) {
  if (!stdin.isTTY || !stdin.setRawMode) throw new Error('Run this command in an interactive terminal');
  stdout.write(prompt);
  stdin.setRawMode(true); stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const onData = chunk => {
      for (const char of String(chunk)) {
        if (char === '\r' || char === '\n') {
          stdin.off('data', onData); stdin.setRawMode(false); stdin.pause(); stdout.write('\n');
          resolve(value); return;
        }
        if (char === '\u0003') {
          stdin.off('data', onData); stdin.setRawMode(false); stdin.pause(); stdout.write('\n');
          reject(new Error('Cancelled')); return;
        }
        if (char === '\u007f' || char === '\b') { value = value.slice(0, -1); continue; }
        value += char;
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const username = (await rl.question('Admin username: ')).trim();
  const fullName = (await rl.question('Full name: ')).trim();
  rl.close();
  if (!username || username.length > 80 || !fullName || fullName.length > 150) throw new Error('Enter a valid username and full name');
  const password = await secret('Password (12+ characters, hidden): ');
  const confirm = await secret('Confirm password (hidden): ');
  if (password.length < 12 || password !== confirm) throw new Error('Passwords must match and contain at least 12 characters');
  const hash = await bcrypt.hash(password, 12);
  const db = await getPool();
  await db.request().input('username', username).input('fullName', fullName).input('hash', hash)
    .query(`INSERT dbo.SystemUsers(Username,PasswordHash,FullName,Role)
      VALUES(@username,@hash,@fullName,'Admin')`);
  console.log('Admin account created.');
  await pool.close();
}
main().catch(error => { console.error(error.message); process.exitCode = 1; pool.close().catch(() => {}); });
