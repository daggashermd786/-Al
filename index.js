
const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '20kb' }));

const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BAGGA SHER MD</title>

<style>
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  background: #080d18;
  color: white;
  font-family: Arial, sans-serif;
  padding: 20px;
}

.container {
  max-width: 850px;
  margin: 35px auto;
}

header {
  text-align: center;
  margin-bottom: 30px;
}

header h1 {
  color: #39a5ff;
  font-size: 30px;
  letter-spacing: 2px;
}

header p {
  color: #aab5c9;
  margin-top: 10px;
}

.card {
  background: #111c30;
  padding: 22px;
  border: 1px solid #263650;
  border-radius: 15px;
  margin-bottom: 20px;
}

.card h2 {
  margin-bottom: 15px;
  font-size: 21px;
}

label {
  display: block;
  margin: 17px 0 8px;
  color: #c9d5e8;
}

input, select {
  width: 100%;
  padding: 14px;
  border-radius: 9px;
  border: 1px solid #344762;
  background: #091426;
  color: white;
  font-size: 16px;
  outline: none;
}

button {
  padding: 13px 17px;
  border: 0;
  border-radius: 9px;
  background: #1688ef;
  color: white;
  font-weight: bold;
  cursor: pointer;
}

button:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.generate {
  width: 100%;
  margin-top: 20px;
  font-size: 16px;
}

.copyall {
  width: 100%;
  margin-top: 15px;
  background: #168b63;
}

.server {
  background: #0a1628;
  padding: 15px;
  border: 1px solid #293c57;
  border-radius: 10px;
  margin-top: 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.server a {
  color: #56b5ff;
  text-decoration: none;
  word-break: break-all;
}

.name {
  font-weight: bold;
  color: white;
  margin-bottom: 8px;
}

.status {
  font-size: 12px;
  color: #49d99b;
  margin-top: 7px;
}

#error {
  color: #ff8585;
  margin-top: 12px;
}

#progress {
  color: #64b9ff;
  margin-top: 15px;
}

.small {
  font-size: 12px;
  color: #9baac0;
  margin-bottom: 10px;
}

.footer {
  text-align: center;
  color: #8291a9;
  padding: 20px;
  font-size: 12px;
}
</style>
</head>

<body>

<div class="container">

<header>
  <h1>BAGGA SHER MD</h1>
  <p>HEROKU MULTI SERVER GENERATOR</p>
</header>

<div class="card">

<h2>Create Multiple Servers</h2>

<label>Base Server Name</label>

<input
  id="base"
  placeholder="Example: BAGGA"
  maxlength="20"
>

<label>Total Servers</label>

<select id="count">
  <option value="10">10 Servers</option>
  <option value="20">20 Servers</option>
  <option value="30">30 Servers</option>
  <option value="40">40 Servers</option>
  <option value="50">50 Servers</option>
  <option value="100">100 Servers</option>
</select>

<button
  class="generate"
  id="generate"
  onclick="generateServers()"
>
CREATE HEROKU SERVERS
</button>

<div id="progress"></div>
<div id="error"></div>

</div>

<div class="card">

<h2>Created Servers</h2>

<p class="small" id="total">
Total: 0 Servers
</p>

<div id="servers"></div>

<button
  class="copyall"
  onclick="copyAll()"
>
COPY ALL SERVER LINKS
</button>

</div>

<div class="footer">
  POWERED BY BAGGA SHER MD
</div>

</div>

<script>

let serverList = [];

async function generateServers() {

  const base = document
    .getElementById('base')
    .value
    .trim()
    .toLowerCase()
    .replace(/\\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  const count = Number(
    document.getElementById('count').value
  );

  const error = document.getElementById('error');
  const progress = document.getElementById('progress');
  const button = document.getElementById('generate');

  error.textContent = '';
  progress.textContent = '';

  if (!base || base.length < 3) {
    error.textContent = 'Enter a valid base name.';
    return;
  }

  if (base.length > 20) {
    error.textContent = 'Base name is too long.';
    return;
  }

  if (!confirm(
    'Create ' + count + ' Heroku apps using ' + base + '?'
  )) return;

  button.disabled = true;
  serverList = [];
  renderServers();

  let created = 0;
  let failed = 0;

  for (let i = 0; i < count; i++) {

    const name = i === 0
      ? base
      : base + i;

    progress.textContent =
      'Creating ' + (i + 1) +
      ' of ' + count + ': ' + name;

    try {

      const response = await fetch('/api/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ name })
      });

      const data = await response.json();

      if (!response.ok) {

        failed++;

        serverList.push({
          name,
          url: '',
          error: data.error || 'Creation failed'
        });

      } else {

        created++;

        serverList.push({
          name: data.name,
          url: data.url,
          error: ''
        });

      }

    } catch (e) {

      failed++;

      serverList.push({
        name,
        url: '',
        error: 'Network error'
      });

    }

    renderServers();

  }

  progress.textContent =
    'Completed! Created: ' + created +
    ' | Failed: ' + failed;

  button.disabled = false;

}

function renderServers() {

  const container =
    document.getElementById('servers');

  container.replaceChildren();

  document.getElementById('total').textContent =
    'Total: ' + serverList.length + ' Servers';

  serverList.forEach(server => {

    const item = document.createElement('div');
    item.className = 'server';

    const info = document.createElement('div');

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = server.name;

    info.appendChild(name);

    if (server.url) {

      const link = document.createElement('a');

      link.href = server.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = server.url;

      info.appendChild(link);

      const status = document.createElement('div');
      status.className = 'status';
      status.textContent = 'App created';

      info.appendChild(status);

    } else {

      const message = document.createElement('div');
      message.className = 'small';
      message.textContent = 'Error: ' + server.error;

      info.appendChild(message);

    }

    item.appendChild(info);

    if (server.url) {

      const copy = document.createElement('button');

      copy.textContent = 'COPY LINK';

      copy.onclick = () => copyText(server.url);

      item.appendChild(copy);

    }

    container.appendChild(item);

  });

}

async function copyText(text) {

  try {

    await navigator.clipboard.writeText(text);

    alert('Copied successfully!');

  } catch (e) {

    alert('Copy failed. Please copy manually.');

  }

}

function copyAll() {

  const links = serverList
    .filter(server => server.url)
    .map(server => server.name + ' - ' + server.url)
    .join('\\n');

  if (!links) {
    alert('No server links available.');
    return;
  }

  copyText(links);

}

</script>

</body>
</html>`;

app.get('/', (req, res) => {
  res.type('html').send(HTML);
});

app.post('/api/create', async (req, res) => {

  try {

    const token = process.env.HEROKU_API_KEY;

    if (!token) {
      return res.status(500).json({
        error: 'Heroku API key is not configured.'
      });
    }

    const name = String(req.body.name || '').toLowerCase();

    if (
      name.length < 3 ||
      name.length > 30 ||
      !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)
    ) {
      return res.status(400).json({
        error: 'Invalid Heroku app name.'
      });
    }

    const response = await fetch(
      'https://api.heroku.com/apps',
      {
        method: 'POST',

        headers: {
          'Authorization': 'Bearer ' + token,
          'Accept': 'application/vnd.heroku+json; version=3',
          'Content-Type': 'application/json'
        },

        body: JSON.stringify({
          name: name,
          region: 'us'
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.message || data.error || 'Heroku API error'
      });
    }

    return res.json({
      success: true,
      name: data.name,
      url: data.web_url || 'https://' + data.name + '.herokuapp.com'
    });

  } catch (error) {

    console.error('Heroku error:', error.message);

    return res.status(500).json({
      error: 'Internal server error. Please try again.'
    });

  }

});

app.listen(PORT, '0.0.0.0', () => {
  console.log('BAGGA SHER MD RUNNING ON PORT ' + PORT);
});
