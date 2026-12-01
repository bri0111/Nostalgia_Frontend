
import {
  createContext,
  useContext,
  useState,
  useEffect
} from 'react';

import { useAuth } from './AuthContext';

import {
  crearPedidoAPI,
  obtenerMisPedidosAPI
} from '../services/api';

const OrdersContext = createContext();

export function OrdersProvider({ children }) {
  const { usuario, token } = useAuth();
  const usuarioId = usuario?.id;

  const [pedidos, setPedidos] = useState([]);
  const [cargandoPedidos, setCargandoPedidos] = useState(false);
  const [errorPedidos, setErrorPedidos] = useState('');

  // Obtener las compras desde MongoDB al iniciar sesión
  useEffect(() => {
    let activo = true;

    if (!token || !usuarioId) {
      setPedidos([]);
      setCargandoPedidos(false);
      setErrorPedidos('');
      return;
    }

    setPedidos([]);
    setCargandoPedidos(true);
    setErrorPedidos('');

    obtenerMisPedidosAPI(token)
      .then((datos) => {
        if (activo) {
          setPedidos(Array.isArray(datos) ? datos : []);
        }
      })
      .catch((error) => {
        if (activo) {
          setPedidos([]);
          setErrorPedidos(error.message);
        }
      })
      .finally(() => {
        if (activo) {
          setCargandoPedidos(false);
        }
      });

    return () => {
      activo = false;
    };
  }, [token, usuarioId]);

  // Registrar una compra en MongoDB
  async function registrarPedido(
    productos,
    _total,
    datosEntrega
  ) {
    if (!token || !usuarioId) {
      throw new Error('Debes iniciar sesión para comprar.');
    }

    if (!Array.isArray(productos) || productos.length === 0) {
      throw new Error('El carrito está vacío.');
    }

    const datosPedido = {
      productos: productos.map((producto) => ({
        id: producto.id,
        cantidad: producto.cantidad
      })),
      datosEntrega
    };

    // Esperar confirmación de Spring Boot
    const nuevoPedido = await crearPedidoAPI(
      datosPedido,
      token
    );

    // Actualizar la lista solamente después del guardado
    setPedidos((actuales) => [
      nuevoPedido,
      ...actuales
    ]);

    return nuevoPedido;
  }

  const misPedidos = pedidos.filter(
    (pedido) => pedido.usuarioId === usuarioId
  );

  return (
    <OrdersContext.Provider
      value={{
        misPedidos,
        registrarPedido,
        cargandoPedidos,
        errorPedidos
      }}
    >
      {children}
    </OrdersContext.Provider>
  );
}

export function useOrders() {
  return useContext(OrdersContext);
}
