import { Redirect } from 'wouter';

/** Altlinks zur Praxis landen direkt im passenden Abschnitt des Labs-Hubs. */
export default function Praxis() {
  return <Redirect to="/labs#praxis" />;
}
