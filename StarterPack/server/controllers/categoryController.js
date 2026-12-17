import Category from '../models/Category.js';
import Movie from '../models/Movie.js';

// @desc    Get all categories with movie counts
// @route   GET /api/categories
// @access  Public
export const getCategories = async (req, res, next) => {
  try {
    const { search = '', activeOnly } = req.query;
    const filter = {};

    if (activeOnly === 'true') {
      filter.isActive = true;
    }

    if (search.trim()) {
      filter.$or = [
        { name: { $regex: search.trim(), $options: 'i' } },
        { description: { $regex: search.trim(), $options: 'i' } }
      ];
    }

    const categories = await Category.find(filter).sort({ name: 1 }).lean();

    // Count movies per category so the UI can display genre counts
    const counts = await Movie.aggregate([
      { $unwind: '$categories' },
      { $group: { _id: '$categories', count: { $sum: 1 } } }
    ]);
    const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

    const enriched = categories.map((cat) => ({
      ...cat,
      movieCount: countMap.get(cat._id.toString()) || 0
    }));

    res.json({
      success: true,
      message: 'Categories retrieved successfully',
      data: enriched
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single category by ID
// @route   GET /api/categories/:id
// @access  Public
export const getCategoryById = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      res.status(404);
      throw new Error('Category not found');
    }

    res.json({
      success: true,
      message: 'Category retrieved successfully',
      data: category
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new category
// @route   POST /api/categories
// @access  Private/Admin
export const createCategory = async (req, res, next) => {
  try {
    const { name, description, isActive } = req.body;

    if (!name || !name.trim()) {
      res.status(400);
      throw new Error('Category name is required');
    }

    const existing = await Category.findOne({
      name: { $regex: `^${name.trim()}$`, $options: 'i' }
    });
    if (existing) {
      res.status(400);
      throw new Error('A category with this name already exists');
    }

    const category = await Category.create({
      name: name.trim(),
      description: description ? description.trim() : '',
      isActive: isActive !== undefined ? Boolean(isActive) : true
    });

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: category
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a category
// @route   PUT /api/categories/:id
// @access  Private/Admin
export const updateCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      res.status(404);
      throw new Error('Category not found');
    }

    if (req.body.name !== undefined) {
      const trimmed = String(req.body.name).trim();
      if (!trimmed) {
        res.status(400);
        throw new Error('Category name cannot be empty');
      }
      category.name = trimmed;
    }

    if (req.body.description !== undefined) {
      category.description = String(req.body.description).trim();
    }

    if (req.body.isActive !== undefined) {
      category.isActive = Boolean(req.body.isActive);
    }

    const updated = await category.save();

    res.json({
      success: true,
      message: 'Category updated successfully',
      data: updated
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a category
// @route   DELETE /api/categories/:id
// @access  Private/Admin
export const deleteCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      res.status(404);
      throw new Error('Category not found');
    }

    const assignedMoviesCount = await Movie.countDocuments({ categories: category._id });
    if (assignedMoviesCount > 0) {
      res.status(400);
      throw new Error(`Cannot delete category: ${assignedMoviesCount} movie(s) are assigned to it`);
    }

    await category.deleteOne();

    res.json({
      success: true,
      message: 'Category deleted successfully',
      data: { _id: category._id }
    });
  } catch (error) {
    next(error);
  }
};
