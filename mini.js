const express = require('express');
const axios = require('axios');
const router = express.Router();

// ==================== BAGGA-SHER-MD SERVER URLs ====================

const serverUrls = {
  server1: "https://husnainmd23-64a2823cf36e.herokuapp.com",
  server2: "https://hussgsgsugh-76d5313030b3.herokuapp.com",
  server3: "https://husnainmd26-3244b1255c5b.herokuapp.com",
  server4: "https://husnainmd23-64a2823cf36e.herokuapp.com",
  server5: "https://hamids9-11b3c4cd41cf.herokuapp.com",

  server6: "https://hamids8-e8dc3d918f75.herokuapp.com",
  server7: "https://hamids7-9d61a739c0b4.herokuapp.com",
  server8: "https://hamids6-35ff5ba775d4.herokuapp.com",
  server9: "https://hamids5-54966189ff3a.herokuapp.com",
  server10: "https://hamids4-f98926425ea4.herokuapp.com",

  server11: "https://hamids30-a4168617a27e.herokuapp.com",
  server12: "https://hamids3-3774467c8be1.herokuapp.com",
  server13: "https://hamids29-41eddfb87adf.herokuapp.com",
  server14: "https://hamids28-710151c3e02f.herokuapp.com",
  server15: "https://hamids27-afe79011dd45.herokuapp.com",

  server16: "https://hamids26-e44b14532110.herokuapp.com",
  server17: "https://hamids25-9350b12bb165.herokuapp.com",
  server18: "https://hamids24-081fe51f7c5a.herokuapp.com",
  server19: "https://hamids23-29d05e4d645b.herokuapp.com",
  server20: "https://hamids22-49732709c72b.herokuapp.com",

  server21: "https://hamids21-da5c7eb5c93d.herokuapp.com",
  server22: "https://hamids20-4874f44f95f8.herokuapp.com",
  server23: "https://hamids19-5d0361362dfa.herokuapp.com",
  server24: "https://hamids18-f1cf4d05b392.herokuapp.com",
  server25: "https://hamids17-207ee1ab420e.herokuapp.com",

  server26: "https://hamids16-202e4db963e1.herokuapp.com",
  server27: "https://hamids15-64e1b9181879.herokuapp.com",
  server28: "https://hamids14-2e1683281c2c.herokuapp.com",
  server29: "https://hamids13-28e123e210a4.herokuapp.com",
  server30: "https://hamids12-8717b5aee8b7.herokuapp.com",

  server31: "https://hamids10-cc08078d4a58.herokuapp.com",
  server32: "https://hamid11-a48c57a517da.herokuapp.com",
  server33: "https://hamids2-0080b4163755.herokuapp.com",
  server34: "https://hamids1-650922e9c1f1.herokuapp.com"
};
    


// ==================== GET SERVER LIST ====================
router.get('/servers', (req, res) => {
    const servers = Object.keys(serverUrls).map(key => ({
        id: key,
        name: `Server ${key.replace('server', '')}`,
        url: serverUrls[key]
    }));

    res.json({ servers });
});

// ==================== GET SERVER STATUS ====================
router.get('/status/:serverId', async (req, res) => {
    try {
        const { serverId } = req.params;
        const serverUrl = serverUrls[serverId];

        if (!serverUrl) {
            return res.status(404).json({
                error: 'Server not found'
            });
        }

        const response = await axios.get(`${serverUrl}/active`, {
            timeout: 5000
        });

        return res.json({
            count: response.data.count || 0,
            limit: response.data.limit || 50
        });

    } catch (error) {
        return res.json({
            count: 0,
            limit: 50,
            error: 'Failed to fetch status'
        });
    }
});

// ==================== GENERATE PAIR CODE ====================
router.get('/code', async (req, res) => {
    try {
        const { server, number } = req.query;

        if (!server || !number) {
            return res.status(400).json({
                error: 'Server and number are required'
            });
        }

        const serverUrl = serverUrls[server];

        if (!serverUrl) {
            return res.status(404).json({
                error: 'Server not found'
            });
        }

        const phoneNumber = String(number).replace(/[^\d]/g, '');

        if (phoneNumber.length < 10 || phoneNumber.length > 15) {
            return res.status(400).json({
                error: 'Invalid phone number format'
            });
        }

        const response = await axios.get(
            `${serverUrl}/code`,
            {
                params: {
                    number: phoneNumber
                },
                timeout: 15000,
                headers: {
                    'User-Agent': 'Mozilla/5.0',
                    'Accept': 'application/json'
                }
            }
        );

        if (response.data && response.data.code) {
            return res.json({
                code: response.data.code
            });
        }

        return res.json({
            error: 'No code received'
        });

    } catch (error) {
        console.log(
            error.response?.data || error.message
        );

        return res.status(500).json({
            error: error.response?.data || 'Failed to generate code'
        });
    }
});

// ==================== RANDOM SERVER ====================
router.get('/random', (req, res) => {
    const servers = Object.keys(serverUrls);

    const randomServer =
        servers[Math.floor(Math.random() * servers.length)];

    res.json({
        server: randomServer,
        url: serverUrls[randomServer]
    });
});

module.exports = router;
