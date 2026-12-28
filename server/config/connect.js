/** Connects to MongoDB. Some home and college networks refuse the lookup that "mongodb+srv" needs, so it is retried with public DNS. */
const dns = require("dns");
const mongoose = require("mongoose");

const connect = async (uri, options = {}) => {
  try {
    return await mongoose.connect(uri, options);
  } catch (error) {
    if (error.syscall !== "querySrv" && error.syscall !== "queryTxt") throw error;
    console.log("ℹ️  This network blocked the database lookup. Trying again with public DNS.");
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
    return mongoose.connect(uri, options);
  }
};

module.exports = connect;
