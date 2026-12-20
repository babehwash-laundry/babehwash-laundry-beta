# Task 06: Migrate Domain Feature Components and Sheets

- **Wave**: 2
- **Depends On**: Task 01, Task 02, Task 03 (contract)
- **Status**: Todo

## Objective

Replace `asChild` call sites with `render` and replace hardcoded `rounded-[...]` classes with `base-lyra` radius tokens across delivery, order, POS, and production components without touching any business logic.

## Context & Constraints

- Contract from Task 03: `Button` (and other migrated primitives) accept `render={<... />}` instead of `asChild`.
- Zero changes to order pricing, POS checkout calculations, inventory deduction, production stage transitions, or delivery proof upload logic.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/components/deliveries/DeliveryTaskCard.tsx`
- `apps/web/src/components/deliveries/CompleteDeliverySheet.tsx`
- `apps/web/src/components/orders/OrderDetailView.tsx`
- `apps/web/src/components/pos/PosBottomSheet.tsx`
- `apps/web/src/components/production/ProductionOrderSheet.tsx`

## Implementation Steps

1. Replace `asChild` usages in `DeliveryTaskCard.tsx` and `OrderDetailView.tsx` with `render={<Link ... />}` or `render={<a ... />}`.
2. Replace hardcoded `rounded-[...]` classes in `CompleteDeliverySheet.tsx`, `PosBottomSheet.tsx`, and `ProductionOrderSheet.tsx` with `base-lyra` radius tokens (`rounded-xl`, `rounded-2xl`, `rounded-lg`).
3. Confirm mobile sheet drag handles, footers, and action buttons preserve comfortable tap targets and clear hierarchy.

## Acceptance Criteria

- [ ] Zero occurrences of `asChild` remain in the 5 owned files.
- [ ] Zero hardcoded `rounded-[...]` arbitrary radii remain in the 5 owned files.
- [ ] POS, order, production, and delivery workflows remain functionally identical.

## Verification

```bash
grep -n "asChild\|rounded-\[" apps/web/src/components/deliveries/DeliveryTaskCard.tsx apps/web/src/components/deliveries/CompleteDeliverySheet.tsx apps/web/src/components/orders/OrderDetailView.tsx apps/web/src/components/pos/PosBottomSheet.tsx apps/web/src/components/production/ProductionOrderSheet.tsx || echo "clean"
```
