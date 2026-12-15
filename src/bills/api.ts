import { graphql, type UserError } from '../api.ts';

export type BillType = 'ELECTRICITY' | 'GAS' | 'WATER' | 'HEATING' | 'COMMON_COST' | 'RENT' | 'MORTGAGE' | 'PHONE' | 'INTERNET' | 'INSURANCE' | 'SUBSCRIPTION' | 'OTHER';
export type BillState = 'UNASSIGNED' | 'UNREADABLE' | 'PARSED';
export type StatementStatus = 'DRAFT' | 'SENT' | 'PAID' | 'VOID';
export type Charge = 'AMOUNT_TO_PAY' | 'TOTAL';
export type Frequency = 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
export type Grouping = 'MONTH' | 'TYPE' | 'PROPERTY' | 'PROVIDER';

export type Property = { id: string; name: string; address: { text: string }; archived: boolean };

export type Bill = {
  id: string;
  origin: 'IMPORTED' | 'MANUAL' | 'RECURRING';
  state: BillState;
  reason: string | null;
  propertyId: string | null;
  propertyName: string | null;
  personal: boolean;
  provider: string | null;
  type: BillType | null;
  number: string | null;
  issuedOn: string | null;
  periodFrom: string | null;
  periodTo: string | null;
  dueOn: string | null;
  total: number | null;
  amountToPay: number | null;
  currency: string;
  label: string | null;
  document: { fileId: string; path: string; name: string } | null;
  statement: { id: string; month: string; status: StatementStatus } | null;
  handledOutside: { note: string; at: string } | null;
  createdAt: string;
};

export type Statement = {
  id: string;
  propertyId: string;
  propertyName: string | null;
  month: string;
  status: StatementStatus;
  bills: { bill: Bill; charge: Charge; amount: number | null }[];
  lines: { label: string; amount: number }[];
  subtotals: { type: BillType; amount: number }[];
  total: number | null;
  currency: string;
  message: string | null;
  sentAt: string | null;
  paidAt: string | null;
  share: { url: string; expiresAt: string | null } | null;
};

export type Costs = {
  from: string;
  to: string;
  groups: { key: string; label: string; totals: { currency: string; amount: number }[] }[];
  totals: { currency: string; amount: number }[];
  notCounted: number;
  unassigned: number;
};

export type RecurringCosts = {
  month: string;
  costs: {
    recurringBill: { id: string; label: string; type: BillType; frequency: Frequency; personal: boolean; currency: string; firstMonth: string; lastMonth: string | null };
    propertyName: string | null;
    amount: number;
    perMonth: number;
  }[];
  perMonth: { currency: string; amount: number }[];
};

export type Connection<T> = { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string | null }; totalCount: number };
type Payload<K extends string, T> = { [key in K]: T | null } & { userErrors: UserError[] };

export const TYPE_LABEL: Record<BillType, string> = {
  ELECTRICITY: 'Electricity',
  GAS: 'Gas',
  WATER: 'Water',
  HEATING: 'Heating',
  COMMON_COST: 'Common cost',
  RENT: 'Rent',
  MORTGAGE: 'Mortgage',
  PHONE: 'Phone',
  INTERNET: 'Internet',
  INSURANCE: 'Insurance',
  SUBSCRIPTION: 'Subscription',
  OTHER: 'Other',
};
export const TYPES = Object.keys(TYPE_LABEL) as BillType[];

export const STATUS_LABEL: Record<StatementStatus, string> = { DRAFT: 'Draft', SENT: 'Sent', PAID: 'Paid', VOID: 'Void' };

/** "12 345 HUF". */
export function amount(value: number | null, currency = 'HUF'): string {
  if (value === null) return '';
  return `${value.toLocaleString('hu-HU')} ${currency}`;
}

/** What a bill is, in a few words: its label, else its provider and type. */
export function billTitle(bill: Pick<Bill, 'label' | 'provider' | 'type'>): string {
  return bill.label ?? ([bill.provider, bill.type === null ? null : TYPE_LABEL[bill.type]].filter((p) => p !== null).join(' · ') || 'A bill');
}

/** The period a bill covers: "2026-11-01 – 2026-11-30". */
export function period(bill: Pick<Bill, 'periodFrom' | 'periodTo'>): string {
  if (bill.periodFrom === null && bill.periodTo === null) return '';
  return `${bill.periodFrom ?? '…'} – ${bill.periodTo ?? '…'}`;
}

/** A month as YYYY-MM, `offset` months from now. */
export function monthOf(now: Date, offset = 0): string {
  const date = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** The last day of a YYYY-MM month, as YYYY-MM-DD. */
export function monthEnd(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return `${month}-${String(new Date(year, number, 0).getDate()).padStart(2, '0')}`;
}

const BILL =
  'id origin state reason propertyId propertyName personal provider type number issuedOn periodFrom periodTo dueOn total amountToPay currency label ' +
  'document { fileId path name } statement { id month status } handledOutside { note at } createdAt';
const STATEMENT = `id propertyId propertyName month status bills { bill { ${BILL} } charge amount } lines { label amount } subtotals { type amount } total currency message sentAt paidAt share { url expiresAt }`;
const ERRORS = 'userErrors { path code message }';

export async function listProperties(token: string): Promise<Property[]> {
  return (await graphql<{ properties: Property[] }>(token, 'query BillsProperties { properties { id name address { text } archived } }')).properties;
}

export async function listBills(token: string, filter: Record<string, unknown>, after: string | null): Promise<Connection<Bill>> {
  const data = await graphql<{ bills: Connection<Bill> }>(
    token,
    `query BillsList($filter: BillFilter, $after: String) { bills(filter: $filter, first: 30, after: $after) { nodes { ${BILL} } pageInfo { hasNextPage endCursor } totalCount } }`,
    { filter, after },
  );
  return data.bills;
}

export async function getBill(token: string, id: string): Promise<Bill | null> {
  return (await graphql<{ bill: Bill | null }>(token, `query BillsBill($id: ID!) { bill(id: $id) { ${BILL} } }`, { id })).bill;
}

export async function listStatements(token: string, status: StatementStatus | null, after: string | null): Promise<Connection<Statement>> {
  const data = await graphql<{ statements: Connection<Statement> }>(
    token,
    `query BillsStatements($filter: StatementFilter, $after: String) { statements(filter: $filter, first: 20, after: $after) { nodes { ${STATEMENT} } pageInfo { hasNextPage endCursor } totalCount } }`,
    { filter: status === null ? null : { status }, after },
  );
  return data.statements;
}

export async function getStatement(token: string, id: string): Promise<Statement | null> {
  return (await graphql<{ statement: Statement | null }>(token, `query BillsStatement($id: ID!) { statement(id: $id) { ${STATEMENT} } }`, { id })).statement;
}

export async function getCosts(token: string, from: string, to: string, groupBy: Grouping): Promise<Costs> {
  const data = await graphql<{ costs: Costs }>(
    token,
    'query BillsCosts($from: String!, $to: String!, $groupBy: CostGrouping) { costs(from: $from, to: $to, groupBy: $groupBy) { from to groups { key label totals { currency amount } } totals { currency amount } notCounted unassigned } }',
    { from, to, groupBy },
  );
  return data.costs;
}

export async function getRecurring(token: string, month: string | null): Promise<RecurringCosts> {
  const data = await graphql<{ recurringCosts: RecurringCosts }>(
    token,
    'query BillsRecurring($month: String) { recurringCosts(month: $month) { month costs { recurringBill { id label type frequency personal currency firstMonth lastMonth } propertyName amount perMonth } perMonth { currency amount } } }',
    { month },
  );
  return data.recurringCosts;
}

async function mutate<K extends string, T>(token: string, operation: string, field: string, result: K, selection: string, signature: string, call: string, variables: Record<string, unknown>): Promise<Payload<K, T>> {
  const data = await graphql<Record<string, Payload<K, T>>>(token, `mutation ${operation}(${signature}) { ${field}(${call}) { ${result} { ${selection} } ${ERRORS} } }`, variables);
  return data[field];
}

export const addManualBill = (token: string, input: Record<string, unknown>) =>
  mutate<'bill', Bill>(token, 'AddManualBill', 'addManualBill', 'bill', BILL, '$input: AddManualBillInput!', 'input: $input', { input });
export const assignBill = (token: string, billId: string, propertyId: string | null) =>
  mutate<'bill', Bill>(token, 'AssignBill', 'assignBill', 'bill', BILL, '$input: AssignBillInput!', 'input: $input', { input: { billId, propertyId, personal: propertyId === null } });
export const deleteBill = (token: string, id: string) => mutate<'bill', Bill>(token, 'DeleteBill', 'deleteBill', 'bill', BILL, '$id: ID!', 'id: $id', { id });
export const unmarkHandledOutside = (token: string, id: string) =>
  mutate<'bill', Bill>(token, 'UnmarkBillHandledOutside', 'unmarkBillHandledOutside', 'bill', BILL, '$id: ID!', 'id: $id', { id });
export const markHandledOutside = (token: string, billIds: string[], note: string) =>
  mutate<'bills', Bill[]>(token, 'MarkBillsHandledOutside', 'markBillsHandledOutside', 'bills', BILL, '$input: MarkBillsHandledOutsideInput!', 'input: $input', { input: { billIds, note } });

export const createStatement = (token: string, input: { propertyId: string; month: string; bills: { billId: string }[] }) =>
  mutate<'statement', Statement>(token, 'CreateStatement', 'createStatement', 'statement', STATEMENT, '$input: CreateStatementInput!', 'input: $input', { input });
export const markStatementSent = (token: string, id: string, approvedTotal: number) =>
  mutate<'statement', Statement>(token, 'MarkStatementSent', 'markStatementSent', 'statement', STATEMENT, '$id: ID!, $input: MarkStatementSentInput!', 'id: $id, input: $input', { id, input: { approvedTotal } });
export const markStatementPaid = (token: string, id: string) =>
  mutate<'statement', Statement>(token, 'MarkStatementPaid', 'markStatementPaid', 'statement', STATEMENT, '$id: ID!', 'id: $id', { id });
export const deleteStatement = (token: string, id: string) =>
  mutate<'statement', Statement>(token, 'DeleteStatement', 'deleteStatement', 'statement', STATEMENT, '$id: ID!', 'id: $id', { id });

export const createProperty = (token: string, input: { name: string; address: { postcode: string; city: string; street: string; number: string; floorDoor: string | null } }) =>
  mutate<'property', Property>(token, 'CreateProperty', 'createProperty', 'property', 'id name address { text } archived', '$input: CreatePropertyInput!', 'input: $input', { input });

const RECURRING = 'id label';
export const defineRecurring = (token: string, input: Record<string, unknown>) =>
  mutate<'recurringBill', { id: string; label: string }>(token, 'DefineRecurringBill', 'defineRecurringBill', 'recurringBill', RECURRING, '$input: DefineRecurringBillInput!', 'input: $input', { input });
export const changeRecurringAmount = (token: string, recurringBillId: string, fromMonth: string, value: number) =>
  mutate<'recurringBill', { id: string; label: string }>(token, 'ChangeRecurringAmount', 'changeRecurringAmount', 'recurringBill', RECURRING, '$input: ChangeRecurringAmountInput!', 'input: $input', {
    input: { recurringBillId, fromMonth, amount: value },
  });
export const endRecurring = (token: string, recurringBillId: string, lastMonth: string) =>
  mutate<'recurringBill', { id: string; label: string }>(token, 'EndRecurringBill', 'endRecurringBill', 'recurringBill', RECURRING, '$input: EndRecurringBillInput!', 'input: $input', {
    input: { recurringBillId, lastMonth },
  });
