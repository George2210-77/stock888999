import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  User, 
  signOut, 
  signInWithPopup, 
  GoogleAuthProvider,
  onAuthStateChanged
} from 'firebase/auth';
import { 
  collection, 
  doc, 
  onSnapshot, 
  query, 
  where, 
  setDoc, 
  getDocs,
  CollectionReference,
  DocumentReference
} from 'firebase/firestore';
import { auth, db, seedInitialDataForShop, defaultSettings, handleFirestoreError, OperationType } from '../firebase';
import { Shop, AuthorizedUser } from '../types';

interface ShopContextType {
  user: User | null;
  loading: boolean;
  shop: Shop | null;
  shopId: string | null;
  role: 'owner' | 'Admin' | 'Staff' | null;
  getShopCollection: (colName: string) => CollectionReference;
  getShopDoc: (colName: string, docId: string) => DocumentReference;
  createShop: (shopName: string) => Promise<void>;
  updateAuthorizedEmails: (emails: AuthorizedUser[]) => Promise<void>;
  logout: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
}

const ShopContext = createContext<ShopContextType | undefined>(undefined);

export const ShopProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [shop, setShop] = useState<Shop | null>(null);
  const [shopId, setShopId] = useState<string | null>(null);
  const [role, setRole] = useState<'owner' | 'Admin' | 'Staff' | null>(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      
      if (!currentUser) {
        setShop(null);
        setShopId(null);
        setRole(null);
        setLoading(false);
        return;
      }

      // Logged in! Let's search for the shop they belong to.
      const userEmail = currentUser.email?.toLowerCase() || '';

      // Set up a snapshot listener or fetch shops where they are Owner or Authorized employee
      try {
        // Query 1: Is owner?
        const qOwner = query(collection(db, 'shops'), where('ownerEmail', '==', userEmail));
        let ownerSnap;
        try {
          ownerSnap = await getDocs(qOwner);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, 'shops');
          return;
        }

        if (!ownerSnap.empty) {
          const firstShopDoc = ownerSnap.docs[0];
          const shopData = firstShopDoc.data() as Shop;
          setShop(shopData);
          setShopId(shopData.id);
          setRole('owner');
          setLoading(false);
          
          // Listen to changes for this shop live
          const unsubShop = onSnapshot(doc(db, 'shops', shopData.id), (docS) => {
            if (docS.exists()) {
              setShop(docS.data() as Shop);
            }
          }, (err) => {
            handleFirestoreError(err, OperationType.GET, `shops/${shopData.id}`);
          });
          return () => unsubShop();
        }

        // Query 2: Is authorized staff/employee?
        // We query specifically for shops that contain the user's email in authorizedEmailStrings.
        const qAuthorized = query(collection(db, 'shops'), where('authorizedEmailStrings', 'array-contains', userEmail));
        let authSnap;
        try {
          authSnap = await getDocs(qAuthorized);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, 'shops');
          return;
        }
        let foundShop: Shop | null = null;
        let foundRole: 'Admin' | 'Staff' | null = null;

        if (!authSnap.empty) {
          const firstAuthorizedDoc = authSnap.docs[0];
          const sData = firstAuthorizedDoc.data() as Shop;
          const authUser = sData.authorizedEmails?.find(
            (u) => u.email.toLowerCase() === userEmail
          );
          if (authUser) {
            foundShop = sData;
            foundRole = authUser.role;
          }
        }

        if (foundShop) {
          setShop(foundShop);
          setShopId(foundShop.id);
          setRole(foundRole);
          
          // Listen to changes for this shop live
          const unsubShop = onSnapshot(doc(db, 'shops', foundShop.id), (docS) => {
            if (docS.exists()) {
              const latestShop = docS.data() as Shop;
              setShop(latestShop);
              const latestAuthUser = latestShop.authorizedEmails?.find(
                (u) => u.email.toLowerCase() === userEmail
              );
              if (latestAuthUser) {
                setRole(latestAuthUser.role);
              }
            }
          }, (err) => {
            handleFirestoreError(err, OperationType.GET, `shops/${foundShop!.id}`);
          });
          setLoading(false);
          return () => unsubShop();
        }

        // If no shop found at all, user is logged in but has no shop.
        setShop(null);
        setShopId(null);
        setRole(null);
        setLoading(false);
      } catch (err) {
        console.error("Error looking up user's shop:", err);
        setLoading(false);
      }
    });

    return unsubscribeAuth;
  }, []);

  // Scope a collection under the active shop
  const getShopCollection = (colName: string): CollectionReference => {
    if (!shopId) {
      throw new Error("No active shop selected. Cannot get shop-scoped collection.");
    }
    return collection(db, 'shops', shopId, colName);
  };

  // Scope a document under the active shop
  const getShopDoc = (colName: string, docId: string): DocumentReference => {
    if (!shopId) {
      throw new Error("No active shop selected. Cannot get shop-scoped document.");
    }
    return doc(db, 'shops', shopId, colName, docId);
  };

  // Create a new shop for the owner
  const createShop = async (shopName: string): Promise<void> => {
    if (!user || !user.email) {
      throw new Error("User must be authenticated to create a shop.");
    }
    setLoading(true);
    try {
      const newShopRef = doc(collection(db, 'shops'));
      const newShop: Shop = {
        id: newShopRef.id,
        name: shopName,
        ownerEmail: user.email.toLowerCase(),
        authorizedEmails: [],
        authorizedEmailStrings: [],
        createdAt: Date.now()
      };

      // 1. Create the shop metadata document
      try {
        await setDoc(newShopRef, newShop);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `shops/${newShopRef.id}`);
        return;
      }

      // 2. Seed default items & configurations specifically for this shop
      await seedInitialDataForShop(newShopRef.id, shopName);

      // Update state
      setShop(newShop);
      setShopId(newShopRef.id);
      setRole('owner');
    } catch (err) {
      console.error("Error creating new shop:", err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Update authorized employee emails list (only available for shop Owner)
  const updateAuthorizedEmails = async (emails: AuthorizedUser[]): Promise<void> => {
    if (!shopId || role !== 'owner') {
      throw new Error("Only the shop owner can manage authorized employee emails.");
    }
    try {
      const shopRef = doc(db, 'shops', shopId);
      const emailStrings = emails.map(m => m.email.toLowerCase());
      try {
        await setDoc(shopRef, { 
          authorizedEmails: emails,
          authorizedEmailStrings: emailStrings
        }, { merge: true });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `shops/${shopId}`);
        return;
      }
      setShop(prev => prev ? { ...prev, authorizedEmails: emails, authorizedEmailStrings: emailStrings } : null);
    } catch (err) {
      console.error("Error updating authorized emails:", err);
      throw err;
    }
  };

  const logout = async () => {
    setLoading(true);
    await signOut(auth);
    setShop(null);
    setShopId(null);
    setRole(null);
    setLoading(false);
  };

  const loginWithGoogle = async () => {
    setLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      console.error("Google sign in failed:", err);
      setLoading(false);
      throw err;
    }
  };

  return (
    <ShopContext.Provider value={{
      user,
      loading,
      shop,
      shopId,
      role,
      getShopCollection,
      getShopDoc,
      createShop,
      updateAuthorizedEmails,
      logout,
      loginWithGoogle
    }}>
      {children}
    </ShopContext.Provider>
  );
};

export const useShop = () => {
  const context = useContext(ShopContext);
  if (context === undefined) {
    throw new Error("useShop must be used within a ShopProvider");
  }
  return context;
};
