// Type augmentation for Express Request to include req.user

declare global {
  namespace Express {
    interface Request {
      user?: { id: number; [key: string]: any };
    }
  }
}

export {};
