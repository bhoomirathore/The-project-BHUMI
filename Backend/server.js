require("dotenv/config");
const app = require("./src/app");
const { connectDB } = require("./src/config/db");
const { runStartupSelfCheck } = require("./src/services/blockchain.service");

const PORT = process.env.PORT || 5000;

app.listen(PORT, async () => {
  console.log(`B.H.U.M.I. backend running at http://localhost:${PORT}`);
  await connectDB();
  await runStartupSelfCheck();
});

