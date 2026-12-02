import React, { createContext, Dispatch, ReactNode, useReducer } from "react";

type State = {
  currentSection: string;
};

type Action = {
  type: "SET_SECTION";
  payload: string;
};

type AppContextType = {
  state: State;
  dispatch: Dispatch<Action>;
};

export const AppContext = createContext<AppContextType | undefined>(undefined);

const sectionReducer = (state: State, action: Action): State => {
  switch (action.type) {
    case "SET_SECTION":
      return { ...state, currentSection: action.payload };
    default:
      return state;
  }
};

const initialState: State = {
  currentSection: "overview",
};

export const SectionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(sectionReducer, initialState);
  return <AppContext.Provider value={{ state, dispatch }}>{children}</AppContext.Provider>;
};
