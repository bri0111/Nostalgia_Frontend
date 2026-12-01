
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState
} from 'react';

import { useAuth } from './AuthContext';

import {
  obtenerFavoritosAPI,
  guardarFavoritosAPI
} from '../services/api';

const FavoritesContext = createContext();

export function FavoritesProvider({ children }) {
  const { usuario, token } = useAuth();

  const [favoritos, setFavoritosEstado] = useState([]);
  const [cargandoFavoritos, setCargandoFavoritos] = useState(false);
  const [errorFavoritos, setErrorFavoritos] = useState('');

  const favoritosRef = useRef([]);
  const colaRef = useRef(Promise.resolve());
  const errorCargaRef = useRef(false);

  const usuarioRef = useRef(usuario?.id);
  const tokenRef = useRef(token);

  usuarioRef.current = usuario?.id;
  tokenRef.current = token;

  // Recuperar los favoritos desde MongoDB
  useEffect(() => {
    let activo = true;
    const usuarioId = usuario?.id;

    favoritosRef.current = [];
    setFavoritosEstado([]);
    setErrorFavoritos('');
    errorCargaRef.current = false;

    if (!usuarioId || !token) {
      setCargandoFavoritos(false);
      colaRef.current = Promise.resolve();
      return;
    }

    setCargandoFavoritos(true);

    const carga = obtenerFavoritosAPI(token)
      .then((datos) => {
        if (!activo) return;

        const lista = Array.isArray(datos.productoIds)
          ? datos.productoIds
          : [];

        favoritosRef.current = lista;
        setFavoritosEstado(lista);
      })
      .catch((error) => {
        if (!activo) return;

        console.error(error);
        errorCargaRef.current = true;
        setErrorFavoritos(
          'No se pudieron cargar los favoritos desde MongoDB.'
        );
      })
      .finally(() => {
        if (activo) {
          setCargandoFavoritos(false);
        }
      });

    colaRef.current = carga;

    return () => {
      activo = false;
    };
  }, [usuario?.id, token]);

  // Guardar cambios en MongoDB
  function guardarCambio(calcularNuevaLista) {
    const usuarioId = usuario?.id;

    if (!usuarioId || !tokenRef.current) {
      window.alert('Inicia sesión para guardar favoritos.');
      return Promise.resolve(false);
    }

    const tarea = colaRef.current
      .then(async () => {
        if (usuarioRef.current !== usuarioId) {
          return false;
        }

        if (errorCargaRef.current) {
          throw new Error(
            'No se pudieron cargar los favoritos. Actualiza la página.'
          );
        }

        const nuevos = [
          ...new Set(calcularNuevaLista(favoritosRef.current))
        ];

        // Esperar confirmación de Spring Boot
        const guardados = await guardarFavoritosAPI(
          nuevos,
          tokenRef.current
        );

        if (usuarioRef.current !== usuarioId) {
          return false;
        }

        const lista = guardados.productoIds;

        favoritosRef.current = lista;
        setFavoritosEstado(lista);
        setErrorFavoritos('');

        return true;
      })
      .catch((error) => {
        if (usuarioRef.current === usuarioId) {
          console.error('Error al guardar favoritos:', error);
          setErrorFavoritos(error.message);
          window.alert(
            'No se pudieron guardar los favoritos en MongoDB.'
          );
        }

        return false;
      });

    colaRef.current = tarea;
    return tarea;
  }

  // Agregar o quitar un corazón
  function alternarFavorito(id) {
    return guardarCambio((actuales) =>
      actuales.includes(id)
        ? actuales.filter((favorito) => favorito !== id)
        : [...actuales, id]
    );
  }

  // Conservar compatibilidad con otros componentes
  function setFavoritos(valor) {
    return guardarCambio((actuales) =>
      typeof valor === 'function'
        ? valor(actuales)
        : valor
    );
  }

  return (
    <FavoritesContext.Provider
      value={{
        favoritos,
        setFavoritos,
        alternarFavorito,
        cargandoFavoritos,
        errorFavoritos
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  return useContext(FavoritesContext);
}
