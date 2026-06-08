# frozen_string_literal: true

require_relative "simple_validate/version"
require_relative "simple_validate/validations"

module SimpleValidate
  def self.included(base)
    base.extend(ClassMethods)
    base.instance_variable_set(:@_validations, [])
  end

  module ClassMethods
    def validates(field, **rules)
      @_validations << { field: field, rules: rules }
    end

    def validations
      @_validations
    end

    def inherited(subclass)
      subclass.instance_variable_set(:@_validations, @_validations.dup)
      super
    end
  end

  def valid?
    @errors = []
    self.class.validations.each do |validation|
      Validations.run(self, validation[:field], validation[:rules], @errors)
    end
    @errors.empty?
  end

  def errors
    @errors || []
  end
end
