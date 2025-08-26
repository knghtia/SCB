module.exports = (req, res, next) => {
  req.user = { uid: 'testuid', email: 'test@example.com', role: 'user' };
  next();
};
