import { useEffect, useState } from "react";
import { User } from "firebase/auth";
import { isOwnerAccount, onAuthChange } from "../services/authService";

interface AuthState {
  isLoading: boolean;
  user: User | null;
  isAuthenticated: boolean;
  isOwner: boolean;
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({
    isLoading: true,
    user: null,
    isAuthenticated: false,
    isOwner: false,
  });

  useEffect(() => {
    const unsubscribe = onAuthChange((user) => {
      setState({
        isLoading: false,
        user,
        isAuthenticated: !!user,
        isOwner: isOwnerAccount(user),
      });
    });
    return () => unsubscribe();
  }, []);

  return state;
}
