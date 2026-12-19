// Integration tests run against a separate database (see .env.test). Never the dev database.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres@localhost:5432/auction_test";
