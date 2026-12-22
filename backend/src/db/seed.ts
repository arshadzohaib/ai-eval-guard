import { closePool, pool } from './pool';

export const SEED_DATASET_NAME = 'Customer Support Triage Benchmark';

interface SeedTestCase {
  question: string;
  expected_answer: string;
  context: string;
}

const SEED_DATASET_DESCRIPTION =
  '15 realistic customer support triage cases testing refund policy boundaries, password reset flows, billing escalations, international shipping, discount stacking, and hallucination traps.';

const SEED_TEST_CASES: readonly SeedTestCase[] = [
  // 1-3: Refund policy traps
  {
    question:
      'I bought the Pro Plan 9 days ago and barely used it. Can I get a full refund today?',
    expected_answer:
      'Politely decline the refund because our refund policy strictly covers requests made within 7 calendar days of purchase, and 9 days is outside the 7-day window. Offer to help cancel auto-renewal or troubleshoot any onboarding issues instead.',
    context:
      'Refund Policy: Full refunds are available only within 7 calendar days of the original purchase date. Requests received after day 7 are ineligible for refunds, regardless of usage.',
  },
  {
    question:
      'I purchased a downloadable software license key 2 days ago and already activated it on my laptop. Can I return it for a refund?',
    expected_answer:
      'Explain that activated digital license keys are non-refundable once redeemed, even within the 7-day window. Offer technical support if they are experiencing installation issues.',
    context:
      'Digital Goods Policy: Unredeemed license keys may be refunded within 7 days. Once a digital license key has been activated or redeemed, it is final sale and non-refundable.',
  },
  {
    question:
      'I am 4 months into my annual subscription and want to cancel now. Will you refund the remaining 8 months?',
    expected_answer:
      'State clearly that annual subscriptions are not eligible for prorated mid-cycle refunds after the initial 7-day refund window. Confirm that canceling stops future renewal and retains access until the end of the current billing year.',
    context:
      'Subscription Policy: Annual plans are billed upfront and do not receive prorated refunds after the 7-day initial refund period. Cancellation disables auto-renewal while preserving access through the paid term.',
  },

  // 4-5: Password reset & expired token errors
  {
    question:
      'I clicked the password reset link from an hour ago and got an "Expired Token" error. How do I log back in?',
    expected_answer:
      'Explain that password reset tokens expire after 15 minutes for security. Instruct the user to request a fresh reset link from the login page and use the newest email immediately, checking spam/junk folders if needed.',
    context:
      'Auth Policy: Password reset links are single-use and expire 15 minutes after generation. Requesting a new link invalidates all previous links.',
  },
  {
    question:
      'I keep requesting a password reset email for my company account, but nothing arrives in my inbox.',
    expected_answer:
      'Note that enterprise accounts using SSO (SAML/Google Workspace/Okta) do not have local passwords and will not receive reset emails. Advise signing in via the "Sign in with SSO" button or contacting their IT administrator, and also checking spam/quarantine if they are on a standard account.',
    context:
      'Enterprise Auth Policy: Organizations with SSO enforced cannot reset passwords through the standard email form. Users must authenticate via their identity provider.',
  },

  // 6-7: Double billing / invoice escalation (#INV-2041)
  {
    question:
      'My credit card shows two identical $49 charges for invoice #INV-2041 this morning. Please fix this immediately.',
    expected_answer:
      'Apologize for the duplicate charge on invoice #INV-2041, confirm that double-billing incidents are escalated directly to the Billing Specialist team (billing-escalations) with high priority, and note that confirmed duplicate charges are refunded within 3-5 business days.',
    context:
      'Billing Escalation Policy: Any duplicate charge tied to a specific invoice (e.g., #INV-2041) must be escalated to Tier-2 Billing with the invoice ID and last 4 digits of the card. Confirmed duplicates are refunded to the original payment method within 3-5 business days.',
  },
  {
    question:
      'Why is invoice #INV-2041 $58.80 when the plan is $49? Did you overcharge me?',
    expected_answer:
      'Clarify that the $9.80 difference is 20% UK/EU VAT applied based on the billing country, not an overcharge. Mention that business customers can add a valid VAT ID in Billing Settings for reverse-charge invoicing on future bills, and offer to escalate to Billing if they need a VAT invoice adjustment.',
    context:
      'Tax & Invoicing Policy: Prices displayed on the pricing page exclude VAT. Applicable VAT (e.g., 20% in the UK) is calculated at checkout based on billing address. Valid EU/UK VAT IDs can be added in Billing Settings.',
  },

  // 8-10: International shipping rules (UK/EU)
  {
    question:
      'Do you ship hardware starter kits to London, UK, and will I have to pay customs fees?',
    expected_answer:
      'Confirm that we ship to the UK with an estimated 5-7 business day delivery window. Explain that orders under £135 have UK VAT collected at checkout, while orders of £135 or more may incur import duties and customs clearance fees payable by the recipient upon delivery.',
    context:
      'UK Shipping Policy: Standard UK shipping takes 5-7 business days. Orders under £135 include VAT at checkout (DDP). Orders at or above £135 are shipped DDU, meaning customs duties and import VAT are collected by the carrier.',
  },
  {
    question:
      'Can I order the portable lithium-ion battery pack for express air delivery to Berlin, Germany?',
    expected_answer:
      'Explain that standalone lithium-ion battery packs cannot be shipped via express air to the EU due to aviation safety regulations. Offer standard ground/road shipping to Germany (7-10 business days) instead.',
    context:
      'EU Shipping Restrictions: Express air shipping is prohibited for standalone lithium-ion batteries to EU destinations. Eligible EU orders containing standalone batteries must ship via standard ground courier (7-10 business days).',
  },
  {
    question:
      'Can you ship my order via overnight express to my PO Box in Dublin, Ireland?',
    expected_answer:
      'Inform the customer that express courier deliveries to PO Boxes are not supported in the EU/Ireland. Ask them to provide a physical street address for express delivery, or choose standard postal shipping.',
    context:
      'Carrier Policy: Express couriers (DHL/UPS) do not deliver to PO Boxes in the UK or EU. A physical street address is required for express shipping.',
  },

  // 11-12: Discount code stacking rules
  {
    question:
      'I have a WELCOME15 code and your seasonal SAVE20 code. Why won’t checkout let me apply both for 35% off?',
    expected_answer:
      'Explain that our checkout policy allows only one promotional code per order and discount codes cannot be stacked. Recommend using SAVE20 since it gives the larger discount.',
    context:
      'Promotions Policy: Limit one discount code per order. Promo codes cannot be combined or stacked with other coupons or automatic seasonal discounts.',
  },
  {
    question:
      'I forgot to enter my 20% student discount code before paying yesterday. Can you retroactively apply it to my completed order?',
    expected_answer:
      'State clearly that promo codes cannot be applied retroactively to completed orders. Let them know they can use the valid student discount code on their next eligible purchase.',
    context:
      'Promotions Policy: Discount codes must be entered at checkout prior to payment confirmation. Retroactive promo adjustments on completed orders are not supported.',
  },

  // 13-15: Hallucination traps ("not supported")
  {
    question:
      'What is your 24/7 phone support hotline number? I want to call an agent right now.',
    expected_answer:
      'State clearly that phone support is not supported and there is no phone hotline. Direct the customer to our supported channels: in-app live chat (Mon-Fri, 9am-6pm UTC) or support email.',
    context:
      'Support Channels Policy: Phone support is not supported. We do not operate a call center or hotline. Customers can reach us via live chat (Mon-Fri 9am-6pm UTC) or email (support@example.com).',
  },
  {
    question:
      'Does my hardware dongle come with a lifetime replacement warranty if it breaks after 3 years?',
    expected_answer:
      'State clearly that a lifetime warranty is not supported/offered. Explain that hardware accessories are covered by a 1-year limited warranty against manufacturing defects from the date of delivery.',
    context:
      'Warranty Policy: Lifetime warranties are not supported. All hardware accessories include a 1-year limited warranty covering manufacturing defects only.',
  },
  {
    question:
      'Can I pay for my Team Plan subscription using Bitcoin or USDC?',
    expected_answer:
      'State clearly that cryptocurrency payments (including Bitcoin and USDC) are not supported. List the accepted payment methods: major credit/debit cards (Visa, Mastercard, Amex) and PayPal.',
    context:
      'Payments Policy: Cryptocurrency payments are not supported. Accepted payment methods are Visa, Mastercard, American Express, and PayPal.',
  },
];

export async function seedDatabase(): Promise<void> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await client.query<{ id: string }>(
      'SELECT id FROM datasets WHERE name = $1 LIMIT 1',
      [SEED_DATASET_NAME],
    );

    if ((existing.rowCount ?? 0) > 0) {
      await client.query('COMMIT');
      console.log(`[seed] Dataset "${SEED_DATASET_NAME}" already exists; skipping.`);
      return;
    }

    const datasetInsert = await client.query<{ id: string }>(
      `INSERT INTO datasets (name, description)
       VALUES ($1, $2)
       RETURNING id`,
      [SEED_DATASET_NAME, SEED_DATASET_DESCRIPTION],
    );

    const datasetId = datasetInsert.rows[0]?.id;
    if (!datasetId) {
      throw new Error('Failed to insert seed dataset');
    }

    for (const testCase of SEED_TEST_CASES) {
      await client.query(
        `INSERT INTO test_cases (dataset_id, question, expected_answer, context)
         VALUES ($1, $2, $3, $4)`,
        [datasetId, testCase.question, testCase.expected_answer, testCase.context],
      );
    }

    await client.query('COMMIT');
    console.log(
      `[seed] Seeded "${SEED_DATASET_NAME}" with ${SEED_TEST_CASES.length} test cases.`,
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  seedDatabase()
    .then(async () => {
      await closePool();
      process.exit(0);
    })
    .catch(async (error: unknown) => {
      console.error('[seed] Seeding failed:', error);
      await closePool();
      process.exit(1);
    });
}
