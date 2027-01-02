/*jshint esversion: 8 */
const express = require('express');
const bcryptjs = require('bcryptjs');
const jwt = require('jsonwebtoken');
const connectToDatabase = require('../models/db');
const router = express.Router();
const dotenv = require('dotenv');
const pino = require('pino');  // Import Pino logger

//Task 1: Use the `body`,`validationResult` from `express-validator` for input validation
const { body, validationResult } = require('express-validator');


const logger = pino();  // Create a Pino logger instance

dotenv.config();
const JWT_SECRET = process.env.JWT_SECRET;

// รับเฉพาะ string กัน NoSQL operator injection เช่น { "$gt": "" }
const hasValidCredentials = (reqBody) =>
    typeof reqBody.email === 'string' && typeof reqBody.password === 'string';

// คืน user id จาก Bearer token หรือ null ถ้าไม่มี token หรือ token ไม่ถูกต้อง
const getUserIdFromToken = (authHeader) => {
    const match = /^Bearer (\S+)$/i.exec(authHeader || '');
    if (!match) return null;

    try {
        const payload = jwt.verify(match[1], JWT_SECRET, { algorithms: ['HS256'] });
        return payload.user && payload.user.id ? payload.user.id : null;
    } catch (e) {
        return null;
    }
};

router.post('/register', async (req, res) => {
    if (!hasValidCredentials(req.body)) {
        logger.error('Invalid input in register request');
        return res.status(400).json({ error: 'Invalid input' });
    }

    try {
      //Connect to `giftsdb` in MongoDB through `connectToDatabase` in `db.js`.
	  const db = await connectToDatabase();
      const collection = db.collection("users");
      const existingEmail = await collection.findOne({ email: req.body.email });

        if (existingEmail) {
            logger.error('Email id already exists');
            return res.status(400).json({ error: 'Email id already exists' });
        }

        const salt = await bcryptjs.genSalt(10);
        const hash = await bcryptjs.hash(req.body.password, salt);
        const email=req.body.email;
        const newUser = await collection.insertOne({
            email: req.body.email,
            firstName: req.body.firstName,
            lastName: req.body.lastName,
            password: hash,
            createdAt: new Date(),
        });

        const payload = {
            user: {
                id: newUser.insertedId,
            },
        };

        const authtoken = jwt.sign(payload, JWT_SECRET);
        logger.info('User registered successfully');
        res.json({ authtoken,email });
    } catch (e) {
        logger.error(e);
        return res.status(500).send('Internal server error');
    }
});

router.post('/login', async (req, res) => {
    if (!hasValidCredentials(req.body)) {
        logger.error('Invalid input in login request');
        return res.status(400).json({ error: 'Invalid input' });
    }

    try {
        // const collection = await connectToDatabase();
        const db = await connectToDatabase();
        const collection = db.collection("users");
        const theUser = await collection.findOne({ email: req.body.email });

        if (theUser) {
            let result = await bcryptjs.compare(req.body.password, theUser.password);
            if(!result) {
                logger.error('Passwords do not match');
                return res.status(404).json({ error: 'Wrong password' });
            }
            let payload = {
                user: {
                    id: theUser._id.toString(),
                },
            };

            const userName = theUser.firstName;
            const userEmail = theUser.email;

            const authtoken = jwt.sign(payload, JWT_SECRET);
            logger.info('User logged in successfully');
            return res.status(200).json({ authtoken, userName, userEmail });
        } else {
            logger.error('User not found');
            return res.status(404).json({ error: 'User not found' });
        }
    } catch (e) {
        logger.error(e);
        return res.status(500).json({ error: 'Internal server error', details: e.message });
      }
});

// update API
router.put('/update', async (req, res) => {
	// Task 2: Validate the input using `validationResult` and return approiate message if there is an error.

    const errors = validationResult(req);

	// Task 3: Check if `email` is present in the header and throw an appropriate error message if not present.
	if (!errors.isEmpty()) {
        logger.error('Validation errors in update request', errors.array());
        return res.status(400).json({ errors: errors.array() });
    }

    try {
        const email = req.headers.email;

        if (!email) {
            logger.error('Email not found in the request headers');
            return res.status(400).json({ error: "Email not found in the request headers" });
		}

        const tokenUserId = getUserIdFromToken(req.headers.authorization);

        if (!tokenUserId) {
            logger.error('Missing or invalid token in update request');
            return res.status(401).json({ error: 'Invalid token' });
        }

		//Task 4: Connect to MongoDB
		const db = await connectToDatabase();
        const collection = db.collection("users");

		//Task 5: Find user credentials
        const existingUser = await collection.findOne({ email });

        if (!existingUser) {
            logger.error('User not found');
            return res.status(404).json({ error: "User not found" });
        }

        // token ต้องเป็นของเจ้าของอีเมล ไม่งั้นแก้บัญชีคนอื่นได้
        if (existingUser._id.toString() !== tokenUserId) {
            logger.error('Token does not match the account owner');
            return res.status(403).json({ error: 'Forbidden' });
        }

        existingUser.firstName = req.body.name;
        existingUser.updatedAt = new Date();

		//Task 6: Update user credentials in DB
        const updatedUser = await collection.findOneAndUpdate(
            { email },
            { $set: existingUser },
            { returnDocument: 'after' }
        );

		//Task 7: Create JWT authentication with user._id as payload using secret key from .env file
        const payload = {
            user: {
                id: updatedUser._id.toString(),
            },
        };

        const authtoken = jwt.sign(payload, JWT_SECRET);
        logger.info('User updated successfully');

        res.json({ authtoken });
    } catch (error) {
        logger.error(error);
        return res.status(500).send("Internal Server Error");
    }
});
module.exports = router;
