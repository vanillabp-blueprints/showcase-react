#!/bin/sh
set -e
npx playwright test --grep "CUST-001|CUST-002|CUST-003|CUST-004|CUST-005"
