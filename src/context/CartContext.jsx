
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState
} from 'react';

import { useAuth } from './AuthContext';
import { calcularPrecioFinal } from '../utils/precio';

import {
  obtenerProductosAPI,
  obtenerCarritoAPI,
  guardarCarritoAPI,
  vaciarCarritoAPI
} from '../services/api';

const CartContext = createContext();

export function CartProvider({ children }) {
  const { usuario, token } = useAuth();

  const [carrito, setCarritoInterno] = useState([]);
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  const [cargandoCarrito, setCargandoCarrito] = useState(false);
  const [errorCarrito, setErrorCarrito] = useState('');

  const carritoRef = useRef([]);
  const colaRef = useRef(Promise.resolve());
  const usuarioRef = useRef(usuario?.id);
  const tokenRef = useRef(token);

  usuarioRef.current = usuario?.id;
  tokenRef.current = token;

  // Recuperar el carrito desde MongoDB
  useEffect(() => {
    let activo = true;

    carritoRef.current = [];
    setCarritoInterno([]);
    setErrorCarrito('');

    if (!usuario?.id || !token) {
      setCargandoCarrito(false);
      colaRef.current = Promise.resolve();
      return;
    }

    setCargandoCarrito(true);

    const carga = Promise.all([
      obtenerCarritoAPI(token),
      obtenerProductosAPI()
    ])
      .then(([documento, catalogo]) => {
        if (!activo) return;

        const productos = (documento.productos || [])
          .flatMap((item) => {
            const producto = catalogo.find(
              (p) =>
                String(p.id) === String(item.productoId)
            );

            if (!producto) return [];

            return [{
              ...producto,
              precioOriginal: producto.precio,
              precio: calcularPrecioFinal(producto),
              cantidad: item.cantidad
            }];
          });

        carritoRef.current = productos;
        setCarritoInterno(productos);
      })
      .catch((error) => {
        if (!activo) return;

        console.error(error);
        setErrorCarrito(
          'No se pudo recuperar el carrito de MongoDB.'
        );
      })
      .finally(() => {
        if (activo) setCargandoCarrito(false);
      });

    colaRef.current = carga;

    return () => {
      activo = false;
    };
  }, [usuario?.id]);

  // Guardar los cambios en MongoDB
  function guardarCambio(calcularNuevo, eliminar = false) {
    const usuarioId = usuario?.id;

    if (!usuarioId || !tokenRef.current) {
      window.alert(
        'Inicia sesión para guardar tu carrito en MongoDB.'
      );
      return Promise.resolve(false);
    }

    const tarea = colaRef.current
      .then(async () => {
        if (usuarioRef.current !== usuarioId) {
          return false;
        }

        const nuevo = calcularNuevo(carritoRef.current);

        const datos = nuevo.map((p) => ({
          productoId: p.id,
          cantidad: p.cantidad
        }));

        if (eliminar) {
          await vaciarCarritoAPI(tokenRef.current);
        } else {
          await guardarCarritoAPI(
            datos,
            tokenRef.current
          );
        }

        if (usuarioRef.current !== usuarioId) {
          return false;
        }

        carritoRef.current = nuevo;
        setCarritoInterno(nuevo);
        setErrorCarrito('');

        return true;
      })
      .catch((error) => {
        if (usuarioRef.current === usuarioId) {
          console.error(
            'Error al guardar el carrito:',
            error
          );

          setErrorCarrito(
            'No se pudieron guardar los cambios en MongoDB.'
          );

          window.alert(
            'No se pudo guardar el carrito en MongoDB.'
          );
        }

        return false;
      });

    colaRef.current = tarea;
    return tarea;
  }

  // Agregar un producto
  function agregarAlCarrito(producto) {
    return guardarCambio((actual) => {
      const existe = actual.find(
        (p) => p.id === producto.id
      );

      const nuevo = {
        ...producto,
        precioOriginal: producto.precio,
        precio: calcularPrecioFinal(producto)
      };

      if (existe) {
        return actual.map((p) =>
          p.id === producto.id
            ? { ...nuevo, cantidad: p.cantidad + 1 }
            : p
        );
      }

      return [
        ...actual,
        { ...nuevo, cantidad: 1 }
      ];
    }).then((guardado) => {
      if (guardado) {
        setCarritoAbierto(true);
      }
    });
  }

  // Aumentar o disminuir cantidad
  function cambiarCantidad(id, cambio) {
    return guardarCambio((actual) =>
      actual
        .map((p) =>
          p.id === id
            ? { ...p, cantidad: p.cantidad + cambio }
            : p
        )
        .filter((p) => p.cantidad > 0)
    );
  }

  // Eliminar un producto
  function quitarDelCarrito(id) {
    return guardarCambio((actual) =>
      actual.filter((p) => p.id !== id)
    );
  }

  // Vaciar carrito en MongoDB
  function vaciarCarrito() {
    return guardarCambio(() => [], true);
  }

  // Compatibilidad con App.jsx
  function setCarrito(valor) {
    return guardarCambio((actual) =>
      typeof valor === 'function'
        ? valor(actual)
        : valor
    );
  }

  const totalCarrito = carrito.reduce(
    (total, p) => total + p.precio * p.cantidad,
    0
  );

  const cantidadCarrito = carrito.reduce(
    (total, p) => total + p.cantidad,
    0
  );

  return (
    <CartContext.Provider
      value={{
        carrito,
        setCarrito,
        carritoAbierto,
        setCarritoAbierto,
        totalCarrito,
        cantidadCarrito,
        agregarAlCarrito,
        cambiarCantidad,
        quitarDelCarrito,
        vaciarCarrito,
        cargandoCarrito,
        errorCarrito
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
