# 03 — Singleton Classes & Metaclasses

**Time:** 3 hours  
**Goal:** Understand the hidden class every Ruby object carries, why class methods are just instance methods of that hidden class, and how the entire Ruby object model fits together.

---

## 1. The Hidden Class — Every Object Has One

In Ruby, every object has **two** classes:
1. Its **regular class** (what `obj.class` returns)
2. A hidden **singleton class** (also called eigenclass) that belongs only to that specific object

The singleton class sits at the very front of that object's method lookup chain (see Module 02). Methods defined there apply to **only that one object** — no other instance of the same class gets them.

```ruby
str1 = "hello"
str2 = "world"

# Open str1's singleton class and add a method
def str1.shout
  upcase + "!!!"
end

str1.shout   # => "HELLO!!!"
str2.shout   # => NoMethodError — only str1 has this
```

---

## 2. Opening the Singleton Class with `class << obj`

The `class << obj` syntax opens an object's singleton class so you can define multiple methods at once:

```ruby
tiger = Object.new

class << tiger
  def roar
    "ROAAAAAR"
  end

  def hunt
    "stalking..."
  end
end

tiger.roar   # => "ROAAAAAR"
tiger.hunt   # => "stalking..."
```

You can check it exists:

```ruby
tiger.singleton_class          # => #<Class:#<Object:0x...>>
tiger.singleton_methods        # => [:roar, :hunt]
```

---

## 3. Class Methods Are Singleton Methods of the Class

Here's the key insight: **classes are objects too** (instances of `Class`). So a class has its own singleton class. Methods you define with `def self.foo` are stored in that singleton class — that's what "class methods" actually are.

```ruby
class Dog
  def self.species
    "Canis lupus familiaris"
  end
end
```

This is **identical** to:

```ruby
class Dog
end

class << Dog       # open Dog's singleton class
  def species
    "Canis lupus familiaris"
  end
end
```

Both define `species` as a singleton method on the `Dog` object (which is an instance of `Class`).

```ruby
Dog.singleton_methods          # => [:species]
Dog.method(:species).owner     # => #<Class:Dog>  ← the singleton class
```

---

## 4. The Full Object Model Diagram

This is the diagram worth memorizing. Every arrow means "is an instance of" (vertical) or "inherits from" (horizontal):

```
                    ┌─────────────────────────────────────────────┐
                    │           METACLASS LAYER                   │
                    │                                             │
  #<Class:Dog> ──superclass──▶ #<Class:Animal> ──▶ #<Class:Object>
       │                             │                    │
       │ singleton_class of          │                    │
       ▼                             ▼                    ▼
      Dog ─────superclass──────▶ Animal ──────▶ Object ──▶ BasicObject
       │                             │
       │ instance of                 │
       ▼                             ▼
    dog_obj                     animal_obj


  ┌──────────────────────────────────────────┐
  │  Every class is an instance of Class     │
  │  Class itself inherits from Module       │
  │  Module inherits from Object             │
  └──────────────────────────────────────────┘

  Dog.class         # => Class
  Class.class       # => Class   (Class is its own instance)
  Class.superclass  # => Module
  Module.superclass # => Object
```

**Practical takeaway:** When you call `Dog.some_class_method`, Ruby looks it up in `Dog`'s singleton class (`#<Class:Dog>`), then walks up the singleton class chain (`#<Class:Animal>`, etc.), then falls into the regular `Class` → `Module` → `Object` chain.

---

## 5. Singleton Class in Action: Class-Level State

Because the singleton class is just a class, it can hold instance variables. This is how class-level instance variables work (different from class variables `@@`):

```ruby
class Counter
  class << self
    attr_accessor :count   # defines count/count= on Counter's singleton class

    def increment
      @count = (@count || 0) + 1
    end
  end
end

Counter.increment
Counter.increment
Counter.count   # => 2
```

Compare with class variables (`@@`) — they're shared down the inheritance chain, which is usually not what you want:

```ruby
class Animal
  @@count = 0
  def self.count; @@count; end
  def initialize; @@count += 1; end
end

class Dog < Animal; end

Dog.new
Animal.count   # => 1  ← Animal sees Dog's instance!
Dog.count      # => 1  ← both share @@count
```

Class-level instance variables (`@count` inside `class << self`) do NOT share across subclasses — each class has its own.

---

## 6. `define_singleton_method` — Programmatic Singleton Methods

```ruby
obj = Object.new
obj.define_singleton_method(:hello) { "hi from singleton" }
obj.hello   # => "hi from singleton"
```

Useful when you need to add methods to a specific object at runtime without opening its singleton class explicitly.

---

## 7. Why This Matters for Rails

When you see in Rails:

```ruby
class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end
```

`self` inside a class body **is the class itself**. `self.abstract_class=` is calling a singleton method on `ApplicationRecord`.

When you see:

```ruby
module ClassMethods
  def validates(field, **opts)
    # ...
  end
end

def self.included(base)
  base.extend(ClassMethods)
end
```

`base.extend(ClassMethods)` adds `ClassMethods`'s methods to `base`'s **singleton class** — making them available as class methods. We'll dig into `extend` fully in Module 04.

---

## Exercises

### Exercise 1 — Per-object singleton methods

```ruby
alice = Object.new
bob   = Object.new

class << alice
  def greet; "Hi, I'm Alice"; end
end

class << bob
  def greet; "Yo, I'm Bob"; end
end

alice.greet   # ?
bob.greet     # ?

# Now verify:
alice.singleton_class.instance_methods(false)   # only alice's methods
bob.singleton_class.instance_methods(false)
```

**Questions to answer:**
1. Do `alice` and `bob` share the same `greet` implementation?
2. What is `alice.singleton_class.superclass`?

### Exercise 2 — class methods two ways

Write a class `Calculator` with a class method `add(a, b)`. First write it with `def self.add`. Then rewrite it using `class << self`. Verify they produce the same result:

```ruby
Calculator.method(:add).owner   # should be #<Class:Calculator>
Calculator.singleton_methods    # should include :add
```

**Bonus:** Add a class-level `@call_count` that increments each time `add` is called. Use `class << self` + `attr_reader`.

---

## Resources

- [Yehuda Katz — Metaprogramming in Ruby: It's All About the Self](https://yehudakatz.com/2009/11/15/metaprogramming-in-ruby-its-all-about-the-self/)
- [The Ruby Object Model Visualized](https://www.devalot.com/articles/2008/09/ruby-singleton)
- **Book:** Ruby Under a Microscope — Pat Shaughnessy, Chapter 12 (Metaclasses)
- **Book:** Metaprogramming Ruby 2 — Paolo Perrotta, Chapter 2 (The Object Model)
- **YouTube:** Search "Avdi Grimm Ruby object model" or "Ruby eigenclass explained"

---

## What's Next

In [Module 04](04-extend-and-eager-load.md), we put singleton classes to practical use: `extend` adds methods to an object's singleton class, and we'll see how Rails' `ActiveSupport::Concern` uses this pattern to give modules both class-level and instance-level behavior.
