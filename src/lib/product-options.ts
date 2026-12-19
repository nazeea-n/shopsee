export type ProductOptionSource = {
  sizes?: readonly string[] | null;
  colors?: readonly string[] | null;
};

export type VariantSelection = {
  size?: string | null;
  color?: string | null;
};

export function getProductOptions(product: ProductOptionSource) {
  const normalize = (values: readonly string[] | null | undefined) =>
    [...new Set((values ?? []).map((value) => value.trim()).filter(Boolean))];

  return {
    sizes: normalize(product.sizes),
    colors: normalize(product.colors),
  };
}

export function getProductOptionError(
  product: ProductOptionSource,
  selection: VariantSelection,
) {
  const options = getProductOptions(product);
  const size = selection.size?.trim() ?? "";
  const color = selection.color?.trim() ?? "";

  if (options.sizes.length && !size) return "Choose a size before continuing.";
  if (size && !options.sizes.includes(size)) return "Choose an available size for this product.";
  if (options.colors.length && !color) return "Choose a colour before continuing.";
  if (color && !options.colors.includes(color)) return "Choose an available colour for this product.";
  return null;
}

export function getVariantLinesError<
  TProduct extends ProductOptionSource & { id: string; name: string },
  TLine extends VariantSelection & { product_id: string },
>(products: readonly TProduct[], lines: readonly TLine[]) {
  const productsById = new Map(products.map((product) => [product.id, product]));

  for (const line of lines) {
    const product = productsById.get(line.product_id);
    if (!product) return "A product in your bag is no longer available. Refresh and try again.";
    const optionError = getProductOptionError(product, line);
    if (optionError) return `${product.name}: ${optionError}`;
  }

  return null;
}
