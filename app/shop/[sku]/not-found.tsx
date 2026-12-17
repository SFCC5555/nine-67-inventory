// Unknown or inactive product in the store.
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function ShopProductNotFound() {
  return (
    <EmptyState
      title="We couldn't find that product"
      description="It may have been discontinued. Have a look at the rest of the catalog."
      action={
        <ButtonLink href="/shop" variant="brand">
          Back to the store
        </ButtonLink>
      }
    />
  );
}
