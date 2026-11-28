
const crypto = require('crypto');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'Method not allowed'
    });
  }

  try {
    const { name, password } = req.body || {};

    const savedPassword = process.env.PANEL_PASSWORD;
    const token = process.env.HEROKU_API_KEY;

    if (!savedPassword || !token) {
      return res.status(500).json({
        error: 'Server environment variables are missing.'
      });
    }

    if (
      typeof password !== 'string' ||
      password.length !== savedPassword.length ||
      !crypto.timingSafeEqual(
        Buffer.from(password),
        Buffer.from(savedPassword)
      )
    ) {
      return res.status(401).json({
        error: 'Incorrect panel password.'
      });
    }

    if (
      typeof name !== 'string' ||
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
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.heroku+json; version=3',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name,
          region: 'us'
        }),
        signal: AbortSignal.timeout(30000)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.message || data.error || 'Heroku API error'
      });
    }

    return res.status(201).json({
      success: true,
      name: data.name,
      url: data.web_url || 'https://' + data.name + '.herokuapp.com'
    });

  } catch (error) {
    console.error('Server error:', error.message);

    return res.status(500).json({
      error: 'Server request failed. Please try again.'
    });
  }
};
