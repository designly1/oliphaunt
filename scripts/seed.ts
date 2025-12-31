import { hash } from "@node-rs/argon2";
import db from "../src/lib/db";

const users = [
  {
    name: "Jay Simons",
    email: "jay@designly.biz",
    password: "aaaa",
  },
];

async function seed() {
  console.log("Seeding database...");

  const upsert = db.prepare(`
    INSERT INTO users (name, email, password)
    VALUES (?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET
      name = excluded.name,
      password = excluded.password
  `);

  for (const user of users) {
    const hashedPassword = await hash(user.password);
    upsert.run(user.name, user.email, hashedPassword);
    console.log(`✓ Upserted user: ${user.name}`);
  }

  console.log("Done!");
}

seed();
