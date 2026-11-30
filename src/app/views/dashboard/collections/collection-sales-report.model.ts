export interface CollectionSalesReport {
  summary: { total_sales: number | null; orders_count: number | null; products_count: number; variants_count: number; units: number; sales_available: boolean };
  coverage: { unlinked_variants: number; ambiguous_variants: number; excluded_currency_lines: number };
  filters: { from: string | null; to: string | null };
  items: { key: string; order_id: number | null; source: 'imports' | 'orders' | null; order_name: string; orders_count?: number; customer_name?: string; image?: { url_thumbnail: string; url_medium?: string; url_large?: string } | null; date: string | null; product: string; variant: string; sku: string; quantity: number; unit_price: number; amount: number }[];
  grouped?: boolean;
  total: number; current_page: number; last_page: number;
}
