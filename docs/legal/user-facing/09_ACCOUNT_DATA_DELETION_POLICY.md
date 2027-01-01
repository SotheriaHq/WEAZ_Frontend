# ARU Account and Data Deletion Policy

Version: `2026.11.28-v1.8`

Effective Date: December 13, 2026

Governing Entities: Soteria Genesis Limited (Nigeria), operator of ARU

Privacy & Deletion Desk: `privacy@{{LEGAL_EMAIL_DOMAIN}}` / `dpo@{{LEGAL_EMAIL_DOMAIN}}`

Web Deletion Portal: [{{LEGAL_WEB_DOMAIN}}/account/delete](https://{{LEGAL_WEB_DOMAIN}}/account/delete)

---

## 1. Purpose, Scope, and Regulatory Compliance

This Account and Data Deletion Policy ("Policy") provides a transparent, legally binding explanation of the account closure, data pseudonymization, cryptographic erasure, and statutory record retention mechanisms deployed across the ARU ecosystem (web, iOS, Android, and API).

This Policy is formulated in strict compliance with:
* **Apple App Store Review Guidelines (Guideline 5.1.1(v) — Account Deletion)**;
* **Google Play Developer Policy (Data Deletion Requirements)**;
* **Nigeria Data Protection Act (NDPA 2023, Section 34 — Right to Erasure)**;
* **General Data Protection Regulation (GDPR Art. 17 — Right to Erasure / "Right to be Forgotten")**;
* **California Consumer Privacy Act as amended (CCPA / CPRA — Right to Delete)**;
* **Companies and Allied Matters Act (CAMA 2020) & Nigerian Tax Regulations (Mandatory Financial Retention)**.

---

## 2. In-App and Web Deletion Mechanisms

In compliance with mobile platform store guidelines and global privacy standards, ARU provides self-service, easily discoverable account deletion pathways across all supported platforms:

### 2.1. Mobile Application (iOS & Android)
1. Navigate to **Account / Profile** > **Settings** (gear icon);
2. Select **Security & Privacy** > **Account Management**;
3. Tap **Delete Account**;
4. Review the transaction and escrow disclosures, enter your current password, and confirm by typing the required confirmation phrase ("DELETE");
5. Upon confirmation, the app executes immediate session termination, clearing local tokens from the device's hardware enclave.

### 2.2. Web Platform & Dedicated Deletion Portal
Users without active access to mobile devices may initiate deletion via the web portal at [{{LEGAL_WEB_DOMAIN}}/account/delete](https://{{LEGAL_WEB_DOMAIN}}/account/delete) or by emailing a verified deletion request to `privacy@{{LEGAL_EMAIL_DOMAIN}}`.

---

## 3. Pre-Deletion Prerequisites and Transactional Safeguards

To protect marketplace integrity, prevent escrow abandonment, and comply with commercial fraud-prevention laws, account deletion cannot proceed while certain active states exist:

| Account State / Condition | Platform Requirement Before Deletion Can Proceed |
|---|---|
| **Active Standard Orders (In-Transit)** | All pending deliveries must reach confirmed carrier status and the 72-hour buyer inspection window must expire. |
| **Active Custom / Bespoke Commissions** | The custom order must be fulfilled, accepted by the buyer, or formally cancelled with escrow funds disbursed. |
| **Open Dispute or Arbitration** | Any active dispute filed under the Dispute Resolution Mechanism must be formally resolved by the admin arbitration desk. |
| **Pending Escrow Payouts** | Brand owners must disburse or clear any accrued payout balances exceeding the ₦5,000 minimum threshold. |
| **Sole Brand Ownership** | A Brand owner cannot delete their personal login if their Brand has active inventory or pending orders without first transferring ownership or closing the digital storefront. |

*If any of the above conditions are detected during a deletion attempt, the user will be presented with a clear diagnostic summary detailing the specific transactions requiring resolution before closure.*

---

## 4. Technical Architecture: Soft Deactivation and Cryptographic Pseudonymization

Under Nigerian corporate law (CAMA 2020), anti-money laundering statutes (SCUML), and international financial audit standards, e-commerce platforms must preserve unbroken transaction ledgers. To balance statutory retention duties with user privacy rights, ARU utilizes **irreversible cryptographic pseudonymization** rather than raw database row deletion.

1. **An active user account.**
2. **Immediate token revocation**, once you initiate deletion and pass the security checks: refresh tokens are purged and biometric keys are invalidated.
3. **Identifier replacement**, in a single database transaction:
    * email replaced with an anonymous, non-routable placeholder address;
    * username replaced with a deleted-account placeholder containing the deletion timestamp;
    * password hash nullified and credential status set to deactivated;
    * profile PII purged — phone, addresses, avatars, and sizing profiles.
4. **An irreversibly anonymized node** remains in the historical financial ledger.

### 4.1. What Is Immediately and Irreversibly Erased:
1. **Direct Profile Identifiers**: First name, last name, phone number, physical residential addresses, avatar photography, profile biography, and social links;
2. **Sizing & Biometric Measurement Profiles**: All stored custom body measurements, fitting notes, sizing preferences, and 3D silhouette records;
3. **Authentication Credentials**: Password hashes (Argon2id), trusted device biometric tokens, SMS OTP bindings, and OAuth identity links;
4. **Marketing & Telemetry**: Notification preferences, push tokens (FCM/APNS), and active market signal tracking queues.

### 4.2. What Is Pseudonymized:
1. **User Table Record**: The database record remains structurally intact to preserve foreign-key relational integrity in order ledgers, but the email is overwritten with a non-routable deleted-account placeholder containing the deletion timestamp and account identifier, the username is overwritten with a deleted-account placeholder containing the deletion timestamp, and the account status is permanently set to deactivated;
2. **Public Reviews & Ratings**: Product reviews authored by the user remain visible to assist other buyers, but the author attribution is permanently replaced with "Verified ARU Shopper" and all links to the profile are removed.

---

## 5. Brand Storefronts, Products, and Collaborative Workspaces

When a Brand Owner or Designer initiates account deletion:
1. **Digital Storefront Deactivation**: The Brand's public storefront (`{{LEGAL_WEB_DOMAIN}}/@brandname`) is immediately taken offline;
2. **Product Unlisting**: All active ready-to-wear products and bespoke custom service listings are unlisted from the Market and search index;
3. **Runway Portfolio Handling**: Public runway lookbooks authored by the Brand are unlinked from search discovery and archived;
4. **Collaborative Collections**: For shared collections featuring co-designers, primary ownership must be transferred to a verified co-creator prior to deletion. If no transfer occurs, the shared collection is converted to an unlisted archive.

---

## 6. Statutory Data Retention Schedule

Pursuant to GDPR Article 17(3)(b),(e) and NDPA Section 34(2), the right to erasure does not apply to data that ARU is legally required to retain for regulatory compliance, tax administration, fraud prevention, or legal defense. 

The following statutory retention periods apply:

| Data Category | Specific Records | Retention Timeline | Legal / Regulatory Basis |
|---|---|---|---|
| **Commercial Invoices & Ledgers** | Order receipts, item breakdowns, currency conversion snapshots, transaction ledgers | **7 Years** | Companies and Allied Matters Act (CAMA 2020), FIRS Tax Acts |
| **Escrow & Payout Records** | Settlement disbursement logs, bank account reference tokens, gateway transfer IDs | **7 Years** | Central Bank of Nigeria (CBN) Electronic Payments Guidelines |
| **KYC / AML Documentation** | Brand owner NIN records, CAC business registration certificates, workshop proof | **7 Years** from store closure | Special Control Unit Against Money Laundering (SCUML) / Money Laundering (Prevention and Prohibition) Act 2022 |
| **Dispute & Chargeback Archives** | Inspection photos, carrier tracking logs, buyer-designer dispute communications | **5 Years** | Limitation Act (Lagos State), Commercial Litigation Defense |
| **Security & Authentication Logs** | IP address logs, intrusion detection events, login timestamp audit trails | **90 Days** | Cybersecurity and Platform Defense (Legitimate Interest) |
| **Legal Acceptances** | Cryptographic hash of Terms of Service and Privacy Policy consent records | **7 Years** | Evidence of Contractual Agreement (Evidence Act 2011) |

*All retained records are isolated in encrypted, restricted-access cold storage and are strictly inaccessible to operational platform staff except upon subpoena or authorized regulatory audit.*

---

## 7. Third-Party Service Providers and Sub-Processor Erasure

Upon processing a deletion request, ARU automatically propagates deletion instructions to our authorized infrastructure and payment sub-processors:
* **Payment Gateways (Paystack)**: Tokenized customer profiles are detached from ARU merchant accounts. Note that payment processors maintain their own independent statutory banking retention obligations under CBN, PCI-DSS, and FinCEN regulations;
* **Media Storage (Cloudflare R2 / Cloudflare CDN)**: Profile images, private measurement snapshots, and custom order sketches are permanently deleted from object storage, with CDN edge cache invalidation completed within 48 hours;
* **Transactional Email & Push (Resend / AWS SES / Firebase)**: Marketing suppression lists are updated to permanently prevent any subsequent promotional emails or push notifications.

---

## 8. Grace Period and Reactivation

### 8.1. 30-Day Soft Deactivation & Reactivation Window
* **30-Day Cooling-Off Period**: When you submit an account closure request, your account enters an immediate **30-day soft deactivation status**. During this window, your profile and listings are completely hidden from public view and sessions are terminated;
* **Submitting a Reactivation Request**: If you change your mind within thirty (30) calendar days, you may log in and submit an **Account Reactivation Request** or email `privacy@{{LEGAL_EMAIL_DOMAIN}}` from your registered email address to restore your account, active bag, and saved fitting cards without loss of data;
* **Permanent Pseudonymization**: If no reactivation request is submitted within thirty (30) days, the system executes final, irreversible cryptographic pseudonymization as detailed in Section 4.

### 8.2. Irreversibility & Re-Registration
* **Post-Grace Permanence**: Once the 30-day window expires and cryptographic pseudonymization occurs, **the action is permanent and irreversible**. ARU technical support cannot restore deleted profiles, saved wishlists, measurement cards, or discount credits;
* **Re-registration**: Users may register a new account on ARU at any time using their original email address or phone number. However, the newly created account will be completely unlinked from the historical, pseudonymized profile and will start with a fresh user ID and clean history.


---

## 9. Comprehensive Data Rights Requests (Access, Portability, Rectification)

Prior to initiating account deletion, users may exercise their full suite of data protection rights under GDPR, NDPA, and CCPA:
1. **Data Portability (GDPR Art. 20 / NDPA Sec. 32)**: You may request a machine-readable export (JSON format) of your complete account history, including past order invoices, custom commission specifications, and active sizing profiles by emailing `privacy@{{LEGAL_EMAIL_DOMAIN}}`;
2. **Rectification (GDPR Art. 16 / NDPA Sec. 33)**: You may update or correct inaccurate profile, billing, or measurement information directly within the app settings.

---

## 10. Protection of Minors

ARU does not knowingly permit individuals under the age of 18 (or the age of majority in their jurisdiction) to hold active accounts. If ARU discovers that an underage user has created an account, ARU will immediately execute unilateral account deactivation and data pseudonymization in accordance with this Policy.

Parents or legal guardians who become aware that a minor has submitted personal data to ARU should immediately contact `privacy@{{LEGAL_EMAIL_DOMAIN}}` for expedited priority removal.

---

## 11. Policy Modifications and Store Compliance Notifications

ARU regularly audits this Policy to ensure ongoing alignment with mobile app store policies (Apple App Store & Google Play Store) and evolving data privacy statutes. When material updates are made:
* The `Version` and `Effective Date` will be updated;
* Active users will receive in-app notice prior to enforcement;
* An archive of previous policy versions is maintained at [{{LEGAL_WEB_DOMAIN}}/legal/archive](https://{{LEGAL_WEB_DOMAIN}}/legal/archive).

---

## 12. Contact Directory & Data Protection Officer

For all questions regarding account deletion, data erasure, portability requests, or regulatory privacy inquiries, please contact our dedicated Data Protection team:

* **Data Protection Officer (DPO)**: `dpo@{{LEGAL_EMAIL_DOMAIN}}`
* **Privacy & Deletion Desk**: `privacy@{{LEGAL_EMAIL_DOMAIN}}`
* **General User Support**: `support@{{LEGAL_EMAIL_DOMAIN}}`
* **Legal & Regulatory Inquiries**: `legal@{{LEGAL_EMAIL_DOMAIN}}`
* **Mailing Address**:  
  **Soteria Genesis Limited**  
  Attn: Data Protection Officer  
  No. 12, Adefarati, Church Street, Power Line, Lekki,  
  Lagos, Nigeria  
* **Dedicated Deletion Portal**: [{{LEGAL_WEB_DOMAIN}}/account/delete](https://{{LEGAL_WEB_DOMAIN}}/account/delete)

---

## Custom-order subscription queue terms

### Subscription custom-order policy scope and consumer rights

The subscription queue rules in this document apply to new custom-order queue purchases and subscription agreements shown and accepted under version `2026.10.23-v1.6` or later; the free plan and the plan-ending notices described here apply from version `2026.11.11-v1.7`. Existing orders retain their recorded policy and payment snapshots; ready-to-wear rules are unchanged. Required notice of material changes remains applicable. Nothing here waives mandatory consumer rights, statutory refunds or access to the competent regulator or courts. Where mandatory law requires a different refund, that right prevails. [FCCPC consumer rights](https://fccpc.gov.ng/consumers/consumer-rights-responsibilities/rights-responsibilities/) explains cancellation rights and reasonable charges.

## Queue obligations, subscription cancellation and financial evidence

Cancelling a brand subscription stops future renewal and keeps access until paid-period end; it is not account deletion and does not cancel paid shopper obligations. Existing Pending/Up Next orders, admin promotion holds, Active/Delivery work, unsettled refunds, disputed captures, subscription invoices and financial recovery remain subject to the active-obligation checks in this Policy. A pre-Active cancellation uses the applicable accepted queue-policy quote; deletion never bypasses deductions, legally required refunds or reconciliation. Refund-processing orders remain visible until resolution, and resubmission is an independent payment, not use of a pending refund as credit. On closure, preserve the minimum financial, acceptance, billing, payment, refund, audit and dispute evidence required by existing retention/legal-hold rules; apply the existing anonymization rules to personal information when eligible. Removing a source or closing a brand must not cascade-delete these obligations. Expiry reminders failing or the account being inaccessible does not extend a waiting-order deadline.

### Original-payment conversion for custom-order refunds

When the original custom-order payment was converted into a different provider currency, its refund uses the original payment's recorded exchange-rate snapshot. ARU records the refund conversion, currency and provider amount for reconciliation; later exchange-rate changes do not reprice the refund. Shared-payment refunds use cumulative minor-unit rounding so their total cannot exceed the captured amount. If the original conversion cannot be verified, cancellation remains recorded and the refund requires reconciliation before provider submission. The refund quote identifies any estimated converted amount; provider processing and bank credit remain separate.

An agreed post-Active partial dispute refund returns only the agreed amount. The order continues in its existing production/delivery lane. Each refund is recorded separately, repeat requests cannot duplicate it, and any later full remedy refunds only the remaining refundable balance. Future milestone earnings are reduced for the refunded share; no held milestone becomes payable because of a partial refund.

### Saved-card removal and financial history

Removing a saved card disables reuse and removes its checkout authorization while retaining the minimal deletion record needed to prevent historical backfill from restoring it. A card used for active renewal requires a replacement or cancellation of future renewal first; an already processing payment requires verification. Financial receipts and subscription history follow the existing financial-record retention rules and are not erased by card removal. Subscription notice receipts are associated with the owner and brand and are deleted when those records are deleted.
