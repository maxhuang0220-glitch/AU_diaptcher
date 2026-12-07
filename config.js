export const CONFIG = {
  BIN_ID: "6b160a399ae09061bb9c68ef",
  API_KEY: "$2a$10$cD6Ka0Jdu/.Ufp66WdafG.Ql2.M.j9wkyuRcKv4DnFKT9dO5AFRRy",
  ADMIN_EMAIL: "maxhuang0220@gmail.com"
};

export async function fetchDB() {
  const res = await fetch(`https://api.jsonbin.io/v3/b/${CONFIG.BIN_ID}/latest`, {
    headers: { "X-Master-Key": CONFIG.API_KEY }
  });
  const data = await res.json();
  return data.record;
}

export async function saveDB(updatedRecord) {
  await fetch(`https://api.jsonbin.io/v3/b/${CONFIG.BIN_ID}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Master-Key": CONFIG.API_KEY
    },
    body: JSON.stringify(updatedRecord)
  });
}