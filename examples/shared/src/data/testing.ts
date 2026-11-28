/**
 * A small dataset for the data layer's own tests: customers and their orders, each order's lines keyed by the order
 * and the customer together (a composite key, which no app's dataset has yet), a money column, and a table nothing
 * points at. The apps' datasets live with the apps (Data Studio's GCAT; Loan review's book).
 */
import type { Dataset } from "./types";

const STATUSES = ["delivered", "shipped", "processing", "cancelled"];
const values = (rows: (string | number)[][]) =>
  rows.map((r) => `(${r.map((v) => (typeof v === "number" ? v : `'${v}'`)).join(",")})`).join(",");

export const testDataset: Dataset = {
  tables: ["customers", "orders", "order_items", "notes"],
  async load(db) {
    const customers = Array.from({ length: 20 }, (_, i) => [i + 1, `Customer ${i + 1}`]);
    const orders = Array.from({ length: 40 }, (_, i) => [
      i + 1,
      (i % 20) + 1,
      STATUSES[i % 4]!,
      500 + i * 25,
    ]);
    const items = orders.flatMap(([id, customer]) => [
      [id!, customer!, 1, 2],
      [id!, customer!, 2, 1],
    ]);
    await db.exec(`
      CREATE TABLE customers (id integer PRIMARY KEY, name text NOT NULL);
      CREATE TABLE orders (id integer PRIMARY KEY, customer_id integer NOT NULL REFERENCES customers(id),
        status text NOT NULL, total_cents integer NOT NULL, UNIQUE (id, customer_id));
      CREATE TABLE order_items (order_id integer NOT NULL, customer_id integer NOT NULL, line_number integer NOT NULL,
        quantity integer NOT NULL, PRIMARY KEY (order_id, line_number),
        FOREIGN KEY (order_id, customer_id) REFERENCES orders(id, customer_id));
      CREATE TABLE notes (id integer PRIMARY KEY, body text NOT NULL);
      INSERT INTO customers VALUES ${values(customers)};
      INSERT INTO orders VALUES ${values(orders)};
      INSERT INTO order_items VALUES ${values(items)};
      INSERT INTO notes VALUES (1, 'A note'), (2, 'Another');`);
  },
  format: (column) => (column.endsWith("_cents") ? "money" : undefined),
};
