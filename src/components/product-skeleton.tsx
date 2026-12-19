export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return Array.from({ length: count }, (_, index) => (
    <article className="product-skeleton" key={index} aria-hidden="true">
      <div className="product-skeleton-image" />
      <div className="product-skeleton-info">
        <div className="product-skeleton-line short" />
        <div className="product-skeleton-line" />
        <div className="product-skeleton-line medium" />
        <div className="product-skeleton-line short" />
      </div>
    </article>
  ));
}

export function CategoryGridSkeleton({ count = 10 }: { count?: number }) {
  return Array.from({ length: count }, (_, index) => (
    <div className="category-skeleton" key={index} aria-hidden="true">
      <div className="category-skeleton-image" />
      <div className="product-skeleton-line medium" />
    </div>
  ));
}
