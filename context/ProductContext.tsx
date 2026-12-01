import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AppState } from 'react-native';
import { Product, Category } from '../types';
import { ProductService } from '../services/product.service';

interface ProductContextType {
  products: Product[];
  categories: Category[];
  featuredProducts: Product[];
  isLoading: boolean;
  hasSyncedWithServer: boolean;
  refreshProducts: () => Promise<void>;
  addProduct: (product: Omit<Product, 'id' | 'created_at'>) => Promise<Product>;
  updateProduct: (id: string, updates: Partial<Product>) => Promise<Product>;
  deleteProduct: (id: string) => Promise<void>;
  getProductById: (id: string) => Product | undefined;
}

const ProductContext = createContext<ProductContextType | undefined>(undefined);

export const ProductProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasSyncedWithServer, setHasSyncedWithServer] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    try {
      const [prods, cats] = await Promise.all([
        ProductService.getProducts(),
        ProductService.getCategories(),
      ]);
      setProducts(prods);
      setCategories(cats);
      setHasSyncedWithServer(true);
    } catch (e) {
      console.error('Failed to load products and categories:', e);
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadData(false);

    // Refresh products & categories automatically when app returns to foreground
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadData(true);
      }
    });

    // Periodic background sync so admin product deletions reflect quickly
    const interval = setInterval(() => {
      loadData(true);
    }, 15000);

    return () => {
      sub.remove();
      clearInterval(interval);
    };
  }, [loadData]);

  const refreshProducts = useCallback(async () => {
    await loadData(false);
  }, [loadData]);

  const addProduct = async (productData: Omit<Product, 'id' | 'created_at'>): Promise<Product> => {
    const created = await ProductService.createProduct(productData);
    setProducts((prev) => [created, ...prev]);
    return created;
  };

  const updateProduct = async (id: string, updates: Partial<Product>): Promise<Product> => {
    const updated = await ProductService.updateProduct(id, updates);
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
    return updated;
  };

  const deleteProduct = async (id: string): Promise<void> => {
    await ProductService.deleteProduct(id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const getProductById = (id: string): Product | undefined => {
    return products.find((p) => p.id === id);
  };

  const featuredProducts = products.filter((p) => p.is_featured && p.is_active);

  return (
    <ProductContext.Provider
      value={{
        products,
        categories,
        featuredProducts,
        isLoading,
        hasSyncedWithServer,
        refreshProducts,
        addProduct,
        updateProduct,
        deleteProduct,
        getProductById,
      }}
    >
      {children}
    </ProductContext.Provider>
  );
};

export const useProducts = (): ProductContextType => {
  const context = useContext(ProductContext);
  if (!context) {
    throw new Error('useProducts must be used within a ProductProvider');
  }
  return context;
};
