const app = require('./app');
const config = require('./config');

app.listen(config.port, () => {
  console.log(`API chạy tại http://localhost:${config.port}/api  (Swagger: /api/docs)`);
});
