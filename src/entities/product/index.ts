export { ProductNameInput, type ProductNameInputProps } from './ui/product-name-input'
export { type ProductPick, matchingRows, nameKey, offersCreate, pickOf, timesText } from './lib/suggestions'
export { lacksQuantity, needsQuantity } from './lib/quantity'
export {
  PRODUCTS_KEY,
  useLastPurchaseList,
  usePersonalInflation,
  useProductDetail,
  useProducts,
  useProductsSpending,
  useProductSuggestions,
  useTopProducts,
} from './model/use-product-queries'
export {
  type ProductChange,
  type ProductMake,
  useProductDelete,
  useProductMake,
  useProductMerge,
  useProductUpdate,
} from './model/use-product-mutations'
