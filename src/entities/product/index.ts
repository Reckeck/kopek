export { ProductChoice, type ProductChoiceProps } from './ui/product-choice'
export { type ProductPick, nameKey, pickOf } from './lib/suggestions'
export { lacksQuantity, needsQuantity } from './lib/quantity'
export {
  PRODUCTS_KEY,
  useLastPurchaseList,
  usePersonalInflation,
  useProductDetail,
  useProducts,
  useProductsSpending,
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
