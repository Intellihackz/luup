import { Connection } from "@solana/web3.js";

const connections = new Map<string, Connection>();

export function getConnection(rpcUrl: string): Connection {
  let connection = connections.get(rpcUrl);
  if (!connection) {
    connection = new Connection(rpcUrl, "confirmed");
    connections.set(rpcUrl, connection);
  }
  return connection;
}
