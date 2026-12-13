# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- A reviewer or an auditor. The reviewer opens a shared link, sees the product for the first time, and looks for evidence.
- A customer of an issuer. The customer asks whether the issuer holds reserves for the customer balances. The customer is not technical.
- The team of an issuer. The team opens the page of its own asset to share it.
- A Stellar developer. The developer examines the contract, the getters, and the ledgers behind each value.

## Product Purpose

The zkPoR explorer is a public, read-only page for one asset that a zkPoR registry on Stellar records. It shows what the registry accepted: the attestations, with the total liabilities under a zero-knowledge proof and the reserve sum, and the reserve observations and the disputes. A visitor needs no wallet and sends no transaction.

Success: in the first seconds, a visitor knows whether the reserves reach the liabilities, at which ledger, and whether that claim is still current. Then the visitor can follow each value to the getter and the ledger that produced it.

## Positioning

A general block explorer shows transactions. This explorer shows the state that one registry holds for one asset, and it labels each value with the getter that returned it and the ledger of the read. The registry verified the proof on chain. The explorer reads only registries that its deployments file records.

## Operating Context

- A visitor arrives from a link in a report, a message, or an issuer page.
- The visitor reads one asset page, then opens attestation entries, observation entries, or one dispute.
- Testnet only at this time. Public host: https://zkpor.hoodrun.io.

## Capabilities and Constraints

- Server-rendered pages. No script runs in the browser. The content security policy blocks every resource that the server does not serve itself.
- A font file is allowed when the server serves it (`font-src 'self'`).
- Each value keeps its getter name and the ledger of the read.
- The routes, the `data-field` markup, and the statements on each page stay. An automated check compares the `data-field` values with the registry getters.
- The registry keeps no list of disputes. The explorer opens one dispute by its target attestation and its identifier.
- A record can be absent, unreadable, or refused. Each state has its own statement.

## Brand Commitments

- Name: zkPoR explorer. No logo exists.
- Voice: exact and sober. Statements say what the registry recorded and what it does not prove.
- Reference product: Celenium, the Celestia explorer. The explorer matches its finish: a dark application shell with a side navigation, dense cards, charts drawn from the data, and short identifiers in pills.

## Evidence on Hand

- A synthetic testnet example: 3 attestations, 3 reserve observations (observation 2 is low), and 2 disputes (one answered, one open after its deadline).
- No real issuer, customer, or testimonial exists. Do not invent one.

## Product Principles

- Show the answer first, then the evidence behind it.
- Every value names its source: the getter and the ledger.
- State what a value does not prove. A low observation does not prove insolvency.
- Never show a record as current when its ledger is old.
