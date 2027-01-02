const express = require('express');
const path = require('path');
const app = express();

const indexFile = path.join(__dirname, 'build', 'index.html');

app.use(express.static(path.join(__dirname, 'build')));

app.get('/', function (req, res) {
  res.sendFile(indexFile);
});

// ทุก path ใต้ /app เป็นของ React Router ใช้ regex เพราะ syntax '/app/*' ใช้กับ Express 5 ไม่ได้
app.get(/^\/app(\/.*)?$/, function (req, res) {
  res.sendFile(indexFile);
});

app.listen(9000);
