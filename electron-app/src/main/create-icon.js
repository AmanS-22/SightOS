const { createCanvas } = require('canvas');
const fs = require('fs');
const path = require('path');

const canvas = createCanvas(32, 32);
const ctx = canvas.getContext('2d');

// Draw background
ctx.fillStyle = '#667eea';
ctx.fillRect(0, 0, 32, 32);

// Draw eye
ctx.fillStyle = 'white';
ctx.beginPath();
ctx.arc(16, 16, 10, 0, Math.PI * 2);
ctx.fill();

ctx.fillStyle = '#667eea';
ctx.beginPath();
ctx.arc(16, 16, 5, 0, Math.PI * 2);
ctx.fill();

// Save to file
const buffer = canvas.toBuffer('image/png');
fs.writeFileSync(path.join(__dirname, 'icon.png'), buffer);

console.log('Icon created successfully!');