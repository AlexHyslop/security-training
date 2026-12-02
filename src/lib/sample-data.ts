/**
 * Placeholder data so the shell can be seen before the database is connected.
 * Everything here is invented. Remove once real queries are in place.
 */

export type LicenceState = "trial" | "nfr" | "paid" | "suspended";

export type SampleCustomer = {
  id: string;
  name: string;
  licence: LicenceState;
  users: number;
  completion: number;
  clickRate: number | null;
  lastActivity: string;
};

export const sampleBreadcrumb = ["Provider", "Example MSP"];

export const sampleCustomers: SampleCustomer[] = [
  {
    id: "c1",
    name: "Sample Customer One",
    licence: "paid",
    users: 42,
    completion: 86,
    clickRate: 7,
    lastActivity: "Today",
  },
  {
    id: "c2",
    name: "Sample Customer Two",
    licence: "trial",
    users: 18,
    completion: 31,
    clickRate: null,
    lastActivity: "3 days ago",
  },
  {
    id: "c3",
    name: "Sample Customer Three",
    licence: "paid",
    users: 120,
    completion: 64,
    clickRate: 19,
    lastActivity: "Yesterday",
  },
  {
    id: "c4",
    name: "MSP internal staff",
    licence: "nfr",
    users: 9,
    completion: 100,
    clickRate: 0,
    lastActivity: "Last week",
  },
];
