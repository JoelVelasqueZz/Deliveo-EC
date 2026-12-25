const express = require('express');
const router = express.Router();
const { getPublicReviews } = require('../controladores/despues-de-la-entrega');

// Públicas: ?restaurant_id
router.get('/', getPublicReviews);

module.exports = router;
