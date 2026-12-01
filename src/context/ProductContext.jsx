
import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import {
  obtenerProductosAPI,
  crearProductoAPI,
  actualizarProductoAPI,
  eliminarProductoAPI,
} from '../services/api';

import { useAuth } from './AuthContext';

const ProductContext = createContext();

export function ProductProvider({ children }) {
  const { token, esAdmin } = useAuth();

  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  // Consultar productos almacenados en mongoDB atlas
  async function refrescarProductos() {
    try {
      setCargando(true);
      setError(null);

      const datos = await obtenerProductosAPI();
      setProductos(datos);

      return datos;
    
  } catch (err) {
    console.error('Error al cargar productos:', err);

    // No mostrar productos antiguos si falla MongoDB
    setProductos([]);

    setError(
      'No se pudo conectar con la base de datos.'
    );

    throw err;
  }finally {
      setCargando(false);
    }
  }

    
  useEffect(() => {
    const verificarCatalogo = () => {
      refrescarProductos().catch(() => {});
    };

    // Primera consulta al abrir la tienda
    verificarCatalogo();

    // Volver a consultar cada 15 segundos
    const intervalo = setInterval(
      verificarCatalogo,
      15000
    );

    return () => clearInterval(intervalo);
  }, []);


  // Crear producto en Spring Boot
  async function agregarProducto(producto) {
    if (!esAdmin) {
      throw new Error('No tienes permisos de administrador.');
    }

    const nuevo = await crearProductoAPI(producto, token);
    await refrescarProductos();

    return nuevo;
  }

  // Actualizar producto en Spring Boot
  async function editarProducto(id, cambios) {
    if (!esAdmin) {
      throw new Error('No tienes permisos de administrador.');
    }

    const actualizado = await actualizarProductoAPI(
      id,
      cambios,
      token
    );

    await refrescarProductos();

    return actualizado;
  }

  // Eliminar producto de Spring Boot
  async function borrarProducto(id) {
    if (!esAdmin) {
      throw new Error('No tienes permisos de administrador.');
    }

    await eliminarProductoAPI(id, token);
    await refrescarProductos();

    return true;
  }

  return (
    <ProductContext.Provider
      value={{
        productos,
        cargando,
        error,
        refrescarProductos,
        agregarProducto,
        editarProducto,
        borrarProducto,
      }}
    >
      {children}
    </ProductContext.Provider>
  );
}

export function useProducts() {
  return useContext(ProductContext);
}
