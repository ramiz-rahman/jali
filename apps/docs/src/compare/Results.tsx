import { Tab, Tabs } from "../shell/mdx/Tabs";
import { cells, headers, metrics, rowsFor } from "./data";

export function Results({ rival }: { rival?: string }) {
  const rows = rowsFor(rival);
  return (
    <>
      <Tabs>
        {metrics.map(({ key, label, unit, caption }) => {
          const max = Math.max(...rows.map((row) => Number(row[key])));
          return (
            <Tab label={label} key={key}>
              <figure className="comparison-chart">
                <figcaption>{caption}</figcaption>
                {rows
                  .toSorted((a, b) => Number(a[key]) - Number(b[key]))
                  .map((row) => (
                    <div key={row.id}>
                      <span>{row.label}</span>
                      <strong>
                        {row[key]} {unit}
                      </strong>
                      <div aria-hidden="true">
                        <div style={{ width: (100 * Number(row[key])) / max + "%" }} />
                      </div>
                    </div>
                  ))}
              </figure>
            </Tab>
          );
        })}
      </Tabs>
      <div className="comparison-table" role="region" aria-label="All measurements" tabIndex={0}>
        <table>
          <caption>Gzip sizes, resize times and element counts</caption>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells(rival).map(([name, ...rest]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                {rest.map((value, i) => (
                  <td key={headers[i + 1]}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
